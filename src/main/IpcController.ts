import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { app, BrowserWindow, dialog, ipcMain, IpcMainInvokeEvent, OpenDialogOptions, shell } from 'electron';
import { CampaignAudioRepository } from '../repositories/CampaignAudioRepository';
import { CampaignRepository } from '../repositories/CampaignRepository';
import { CharacterRepository } from '../repositories/CharacterRepository';
import { MonsterNpcRepository } from '../repositories/MonsterNpcRepository';
import { NotificationLogRepository } from '../repositories/NotificationLogRepository';
import { PlayerRepository } from '../repositories/PlayerRepository';
import { SessionRepository } from '../repositories/SessionRepository';
import { VttRepository } from '../repositories/VttRepository';
import { AuthError, AuthService } from '../services/AuthService';
import { ApiConfigService } from '../services/ApiConfigService';
import { DndRulesApiService } from '../services/DndRulesApiService';
import { FreesoundApiService } from '../services/FreesoundApiService';
import { PluginLoaderService } from '../services/PluginLoaderService';
import { SystemSchemaService } from '../services/SystemSchemaService';
import { TranslationApiService } from '../services/TranslationApiService';
import { UtilityApiService } from '../services/UtilityApiService';
import { ValidationError, ValidationService } from '../services/ValidationService';
import { WhatsAppNotificationService } from '../services/WhatsAppNotificationService';
import { IPC_CHANNELS, SendWhatsAppReminderPayload } from '../shared/ipcChannels';
import {
  ApiIntegrationsUpdateInput,
  ApiResetScope,
  CampaignAudioTrackInput,
  CampaignDTO,
  CampaignInput,
  CampaignPlayerDTO,
  CharacterDTO,
  CharacterInput,
  DndSearchCategory,
  InventoryItemInput,
  IpcResult,
  LocalAudioFileSelection,
  LoginInput,
  MonsterNpcInput,
  PlayerDTO,
  PlayerInput,
  RegisterInput,
  SessionInput,
  SystemSchemaInput,
  UserDTO,
  VttAssetCategory,
  VttAssetImportResult,
  VttSceneInput,
  VttSceneUpdateInput,
  VttTokenInput,
  VttTokenUpdateInput,
  WhatsAppConfig,
  WhatsAppSendResult
} from '../shared/types';

export interface IpcControllerDependencies {
  authService: AuthService;
  validationService: ValidationService;
  apiConfigService: ApiConfigService;
  campaignRepository: CampaignRepository;
  playerRepository: PlayerRepository;
  characterRepository: CharacterRepository;
  sessionRepository: SessionRepository;
  monsterNpcRepository: MonsterNpcRepository;
  notificationLogRepository: NotificationLogRepository;
  campaignAudioRepository: CampaignAudioRepository;
  vttRepository: VttRepository;
  dndRulesApiService: DndRulesApiService;
  translationApiService: TranslationApiService;
  whatsAppNotificationService: WhatsAppNotificationService;
  utilityApiService: UtilityApiService;
  freesoundApiService: FreesoundApiService;
  systemSchemaService?: SystemSchemaService;
  pluginLoaderService?: PluginLoaderService;
  allowedEntryFilePath?: string;
}

/**
 * Controlador POO central dos handlers IPC no processo principal do Electron.
 * Aplica autenticação, controle de acesso por perfil/dono, verificação de origem
 * do frame, mascaramento de segredos e validação estrita de entradas.
 */
export class IpcController {
  private readonly deps: IpcControllerDependencies;
  private readonly dynamicSecrets = new Set<string>();
  private registered = false;

  constructor(deps: IpcControllerDependencies) {
    this.deps = deps;
  }

  public registerHandlers(): void {
    if (this.registered) {
      return;
    }
    this.registered = true;

    this.registerAuthHandlers();
    this.registerCampaignHandlers();
    this.registerPlayerHandlers();
    this.registerCharacterHandlers();
    this.registerSessionHandlers();
    this.registerMonsterHandlers();
    this.registerApiHandlers();
    this.registerAudioHandlers();
    this.registerVttHandlers();
    this.registerSystemSchemaHandlers();
    this.registerPluginHandlers();
    this.registerSystemHandlers();
  }

  public disposeHandlers(): void {
    if (!this.registered) {
      return;
    }
    for (const channel of Object.values(IPC_CHANNELS)) {
      ipcMain.removeHandler(channel);
    }
    this.registered = false;
  }

  private registerAuthHandlers(): void {
    this.handle(IPC_CHANNELS.AUTH_LOGIN, async (_event, input: LoginInput) => {
      return this.deps.authService.login(input);
    });

    this.handle(IPC_CHANNELS.AUTH_REGISTER, async (_event, input: RegisterInput) => {
      return this.deps.authService.register(input);
    });

    this.handle(IPC_CHANNELS.AUTH_LOGOUT, async () => {
      this.deps.authService.logout();
    });

    this.handle(IPC_CHANNELS.AUTH_CURRENT_USER, async () => {
      return this.deps.authService.getCurrentUser();
    });
  }

  private registerCampaignHandlers(): void {
    this.handle(IPC_CHANNELS.CAMPAIGN_LIST, async () => {
      const user = this.requireUser();
      return this.deps.campaignRepository.findAllForUser(user.id, user.role, user.email);
    });

    this.handle(IPC_CHANNELS.CAMPAIGN_CREATE, async (_event, input: CampaignInput) => {
      const user = this.requireDm();
      const validated = this.deps.validationService.validateCampaignInput(input);
      return this.deps.campaignRepository.create(user.id, validated);
    });

    this.handle(
      IPC_CHANNELS.CAMPAIGN_UPDATE,
      async (_event, id: number, input: CampaignInput) => {
        const user = this.requireDm();
        const campaignId = this.validatePositiveId(id, 'ID da campanha');
        await this.requireCampaignOwner(campaignId, user.id);

        const validated = this.deps.validationService.validateCampaignInput(input);
        const updated = await this.deps.campaignRepository.update(campaignId, validated);
        if (!updated) {
          throw new Error('Campanha não encontrada.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.CAMPAIGN_DELETE, async (_event, id: number) => {
      const user = this.requireDm();
      const campaignId = this.validatePositiveId(id, 'ID da campanha');
      await this.requireCampaignOwner(campaignId, user.id);

      const deleted = await this.deps.campaignRepository.delete(campaignId);
      if (!deleted) {
        throw new Error('Campanha não encontrada para exclusão.');
      }
    });

    this.handle(IPC_CHANNELS.CAMPAIGN_PLAYERS_LIST, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      const list = await this.deps.playerRepository.listByCampaign(safeCampaignId);
      return list.map((item) => this.sanitizeCampaignPlayerForUser(item, user));
    });

    this.handle(
      IPC_CHANNELS.CAMPAIGN_PLAYER_LINK,
      async (_event, campaignId: number, playerId: number) => {
        const user = this.requireDm();
        const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
        const safePlayerId = this.validatePositiveId(playerId, 'ID do jogador');
        await this.requireCampaignOwner(safeCampaignId, user.id);

        const player = await this.deps.playerRepository.findById(safePlayerId);
        if (!player) {
          throw new Error('Jogador não encontrado.');
        }
        await this.deps.playerRepository.linkToCampaign(safeCampaignId, safePlayerId, true);
      }
    );

    this.handle(
      IPC_CHANNELS.CAMPAIGN_PLAYER_UNLINK,
      async (_event, campaignId: number, playerId: number) => {
        const user = this.requireDm();
        const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
        const safePlayerId = this.validatePositiveId(playerId, 'ID do jogador');
        await this.requireCampaignOwner(safeCampaignId, user.id);
        await this.deps.playerRepository.unlinkFromCampaign(safeCampaignId, safePlayerId);
      }
    );
  }

  private registerPlayerHandlers(): void {
    this.handle(IPC_CHANNELS.PLAYER_LIST, async () => {
      const user = this.requireUser();
      if (user.role === 'DM') {
        const list = await this.deps.playerRepository.findAll(user.id);
        return list.map((item) => this.sanitizePlayerForUser(item, user));
      }
      const list = await this.deps.playerRepository.findAllForPlayerUser(user.id, user.email);
      return list.map((item) => this.sanitizePlayerForUser(item, user));
    });

    this.handle(IPC_CHANNELS.PLAYER_CREATE, async (_event, input: PlayerInput) => {
      const user = this.requireUser();
      const validated = this.deps.validationService.validatePlayerInput(input);
      if (validated.callmebotApiKey) {
        this.trackDynamicSecret(validated.callmebotApiKey);
      }
      if (user.role === 'PLAYER') {
        validated.email = user.email;
      }
      const created = await this.deps.playerRepository.create(validated, user.id);
      return this.sanitizePlayerForUser(created, user);
    });

    this.handle(IPC_CHANNELS.PLAYER_UPDATE, async (_event, id: number, input: PlayerInput) => {
      const user = this.requireUser();
      const playerId = this.validatePositiveId(id, 'ID do jogador');
      await this.requirePlayerModifyAccess(playerId, user);

      const validated = this.deps.validationService.validatePlayerInput(input);
      if (validated.callmebotApiKey) {
        this.trackDynamicSecret(validated.callmebotApiKey);
      }
      if (user.role === 'PLAYER') {
        validated.email = user.email;
      }
      const updated = await this.deps.playerRepository.update(playerId, validated);
      if (!updated) {
        throw new Error('Jogador não encontrado.');
      }
      return this.sanitizePlayerForUser(updated, user);
    });

    this.handle(IPC_CHANNELS.PLAYER_DELETE, async (_event, id: number) => {
      const user = this.requireDm();
      const playerId = this.validatePositiveId(id, 'ID do jogador');
      await this.requirePlayerModifyAccess(playerId, user);

      const deleted = await this.deps.playerRepository.delete(playerId);
      if (!deleted) {
        throw new Error('Jogador não encontrado para exclusão.');
      }
    });
  }

  private registerCharacterHandlers(): void {
    this.handle(IPC_CHANNELS.CHARACTER_LIST_BY_CAMPAIGN, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      const list = await this.deps.characterRepository.findByCampaign(safeCampaignId);
      if (user.role === 'DM') {
        return list;
      }
      const allowed: CharacterDTO[] = [];
      for (const ch of list) {
        if (ch.visibility !== 'private_gm') {
          allowed.push(ch);
          continue;
        }
        const ownsPlayer = await this.deps.playerRepository.isOwnedByUser(
          ch.playerId,
          user.id,
          user.email
        );
        if (ownsPlayer) {
          allowed.push(ch);
        }
      }
      return allowed;
    });

    this.handle(IPC_CHANNELS.CHARACTER_GET, async (_event, id: number) => {
      const user = this.requireUser();
      const characterId = this.validatePositiveId(id, 'ID do personagem');
      const character = await this.requireCharacterReadAccess(characterId, user);
      return character;
    });

    this.handle(IPC_CHANNELS.CHARACTER_CREATE, async (_event, input: CharacterInput) => {
      const user = this.requireUser();
      const validated = this.deps.validationService.validateCharacterInput(input);

      if (user.role === 'DM') {
        await this.requireCampaignOwner(validated.campaignId, user.id);
      } else {
        await this.requireCampaignReadAccess(validated.campaignId, user);
        const ownsPlayer = await this.deps.playerRepository.isOwnedByUser(
          validated.playerId,
          user.id,
          user.email
        );
        if (!ownsPlayer) {
          throw new AuthError('Jogadores só podem criar personagens para o próprio perfil.');
        }
      }

      const player = await this.deps.playerRepository.findById(validated.playerId);
      if (!player) {
        throw new Error('Jogador informado não encontrado.');
      }
      if (user.role === 'DM') {
        await this.requireDmPlayerAccess(validated.campaignId, player, user.id);
      }

      return this.deps.characterRepository.create(validated);
    });

    this.handle(
      IPC_CHANNELS.CHARACTER_UPDATE,
      async (_event, id: number, input: CharacterInput) => {
        const user = this.requireUser();
        const characterId = this.validatePositiveId(id, 'ID do personagem');
        const existing = await this.requireCharacterModifyAccess(characterId, user);

        const validated = this.deps.validationService.validateCharacterInput(input);
        if (validated.campaignId !== existing.campaignId) {
          if (user.role === 'DM') {
            await this.requireCampaignOwner(validated.campaignId, user.id);
          } else {
            throw new AuthError('Jogadores não podem mover personagens para outra campanha.');
          }
        }

        const targetPlayer = await this.deps.playerRepository.findById(validated.playerId);
        if (!targetPlayer) {
          throw new Error('Jogador informado não encontrado.');
        }

        if (user.role === 'DM') {
          await this.requireDmPlayerAccess(validated.campaignId, targetPlayer, user.id);
        } else if (validated.playerId !== existing.playerId) {
          const ownsTargetPlayer = await this.deps.playerRepository.isOwnedByUser(
            validated.playerId,
            user.id,
            user.email
          );
          if (!ownsTargetPlayer) {
            throw new AuthError('Jogadores não podem transferir personagens para outro jogador.');
          }
        }

        const updated = await this.deps.characterRepository.update(characterId, validated);
        if (!updated) {
          throw new Error('Personagem não encontrado.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.CHARACTER_DELETE, async (_event, id: number) => {
      const user = this.requireUser();
      const characterId = this.validatePositiveId(id, 'ID do personagem');
      await this.requireCharacterModifyAccess(characterId, user);

      const deleted = await this.deps.characterRepository.delete(characterId);
      if (!deleted) {
        throw new Error('Personagem não encontrado para exclusão.');
      }
    });

    this.handle(IPC_CHANNELS.CHARACTER_ADD_ITEM, async (_event, input: InventoryItemInput) => {
      const user = this.requireUser();
      const validated = this.deps.validationService.validateInventoryItemInput(input);
      await this.requireCharacterModifyAccess(validated.characterId, user);
      return this.deps.characterRepository.addItem(validated);
    });

    this.handle(
      IPC_CHANNELS.CHARACTER_UPDATE_ITEM,
      async (_event, itemId: number, input: InventoryItemInput) => {
        const user = this.requireUser();
        const safeItemId = this.validatePositiveId(itemId, 'ID do item');
        const itemContext = await this.deps.characterRepository.findItemContext(safeItemId);
        if (!itemContext) {
          throw new Error('Item de inventário não encontrado.');
        }
        await this.requireCharacterModifyAccess(itemContext.characterId, user);
        const validated = this.deps.validationService.validateInventoryItemInput({
          ...input,
          characterId: itemContext.characterId
        });
        const updated = await this.deps.characterRepository.updateItem(safeItemId, validated);
        if (!updated) {
          throw new Error('Item de inventário não encontrado.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.CHARACTER_DELETE_ITEM, async (_event, itemId: number) => {
      const user = this.requireUser();
      const safeItemId = this.validatePositiveId(itemId, 'ID do item');
      const itemContext = await this.deps.characterRepository.findItemContext(safeItemId);
      if (!itemContext) {
        throw new Error('Item de inventário não encontrado.');
      }

      await this.requireCharacterModifyAccess(itemContext.characterId, user);
      const deleted = await this.deps.characterRepository.deleteItem(safeItemId);
      if (!deleted) {
        throw new Error('Item de inventário não encontrado.');
      }
    });
  }

  private registerSessionHandlers(): void {
    this.handle(IPC_CHANNELS.SESSION_LIST_BY_CAMPAIGN, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      const sessions = await this.deps.sessionRepository.findByCampaign(safeCampaignId);
      if (user.role === 'DM') {
        return sessions;
      }
      return sessions.map((s) => ({
        ...s,
        rollHistory: (s.rollHistory ?? []).filter(
          (r) => r.visibility !== 'gm' || r.userId === user.id
        )
      }));
    });

    this.handle(
      IPC_CHANNELS.SESSION_APPEND_ROLL,
      async (
        _event,
        sessionId: number,
        entry: {
          label: string;
          formula: string;
          total: number;
          rolls: number[];
          chosenRoll?: number;
          visibility: 'public' | 'gm';
          rollMode?: 'advantage' | 'normal' | 'disadvantage';
          isCritical?: boolean;
          isFumble?: boolean;
          characterName?: string;
          timestamp: string;
        }
      ) => {
        const user = this.requireUser();
        const safeSessionId = this.validatePositiveId(sessionId, 'ID da sessão');
        const session = await this.deps.sessionRepository.findById(safeSessionId);
        if (!session) {
          throw new Error('Sessão não encontrada.');
        }
        await this.requireCampaignReadAccess(session.campaignId, user);
        const validated = this.deps.validationService.validateRollHistoryInput(entry);
        const saved = await this.deps.sessionRepository.appendRollHistory(safeSessionId, {
          ...validated,
          id: crypto.randomUUID(),
          userId: user.id,
          username: user.username
        });
        if (!saved) {
          throw new Error('Falha ao registrar rolagem na sessão.');
        }
        return saved;
      }
    );

    this.handle(IPC_CHANNELS.SESSION_CREATE, async (_event, input: SessionInput) => {
      const user = this.requireDm();
      const validated = this.deps.validationService.validateSessionInput(input);
      await this.requireCampaignOwner(validated.campaignId, user.id);

      const created = await this.deps.sessionRepository.create(validated);

      if (
        validated.status !== 'AGENDADA' &&
        validated.applyXpToCharacters &&
        validated.xpDistributed > 0
      ) {
        await this.deps.characterRepository.addXpToCampaignCharacters(
          validated.campaignId,
          validated.xpDistributed
        );
      }

      await this.syncCampaignNextSession(
        validated.campaignId,
        validated.status === 'AGENDADA' ? validated.sessionDate : validated.nextSessionDate
      );

      return created;
    });

    this.handle(
      IPC_CHANNELS.SESSION_UPDATE,
      async (_event, id: number, input: SessionInput) => {
        const user = this.requireDm();
        const sessionId = this.validatePositiveId(id, 'ID da sessão');
        const existing = await this.deps.sessionRepository.findById(sessionId);
        if (!existing) {
          throw new Error('Sessão não encontrada.');
        }
        await this.requireCampaignOwner(existing.campaignId, user.id);

        const validated = this.deps.validationService.validateSessionInput(input);
        if (validated.campaignId !== existing.campaignId) {
          await this.requireCampaignOwner(validated.campaignId, user.id);
        }

        const updated = await this.deps.sessionRepository.update(sessionId, validated);
        if (!updated) {
          throw new Error('Falha ao atualizar sessão.');
        }

        if (
          existing.status === 'AGENDADA' &&
          validated.status === 'CONCLUIDA' &&
          validated.applyXpToCharacters &&
          validated.xpDistributed > 0
        ) {
          await this.deps.characterRepository.addXpToCampaignCharacters(
            validated.campaignId,
            validated.xpDistributed
          );
        }

        await this.syncCampaignNextSession(
          validated.campaignId,
          validated.status === 'AGENDADA' ? validated.sessionDate : validated.nextSessionDate
        );

        return updated;
      }
    );

    this.handle(IPC_CHANNELS.SESSION_DELETE, async (_event, id: number) => {
      const user = this.requireDm();
      const sessionId = this.validatePositiveId(id, 'ID da sessão');
      const existing = await this.deps.sessionRepository.findById(sessionId);
      if (!existing) {
        throw new Error('Sessão não encontrada.');
      }
      await this.requireCampaignOwner(existing.campaignId, user.id);

      const deleted = await this.deps.sessionRepository.delete(sessionId);
      if (!deleted) {
        throw new Error('Sessão não encontrada para exclusão.');
      }

      if (existing.status === 'AGENDADA') {
        await this.syncCampaignNextSession(existing.campaignId, null);
      }
    });
  }

  private async syncCampaignNextSession(
    campaignId: number,
    explicitNextSessionDate: string | null | undefined
  ): Promise<void> {
    const sessions = await this.deps.sessionRepository.findByCampaign(campaignId);
    const scheduled = sessions
      .filter((s) => s.status === 'AGENDADA')
      .sort((a, b) => Date.parse(a.sessionDate) - Date.parse(b.sessionDate));

    if (scheduled.length > 0) {
      const now = Date.now();
      const upcoming = scheduled.find((s) => Date.parse(s.sessionDate) >= now);
      const chosen = upcoming ?? scheduled[scheduled.length - 1];
      await this.deps.campaignRepository.updateNextSession(campaignId, chosen.sessionDate);
      return;
    }

    if (explicitNextSessionDate !== undefined) {
      await this.deps.campaignRepository.updateNextSession(campaignId, explicitNextSessionDate);
    }
  }

  private registerMonsterHandlers(): void {
    this.handle(IPC_CHANNELS.MONSTER_LIST_BY_CAMPAIGN, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      return this.deps.monsterNpcRepository.findByCampaign(safeCampaignId);
    });

    this.handle(IPC_CHANNELS.MONSTER_CREATE, async (_event, input: MonsterNpcInput) => {
      const user = this.requireDm();
      const validated = this.deps.validationService.validateMonsterNpcInput(input);
      await this.requireCampaignOwner(validated.campaignId, user.id);
      return this.deps.monsterNpcRepository.create(validated);
    });

    this.handle(
      IPC_CHANNELS.MONSTER_UPDATE,
      async (_event, id: number, input: MonsterNpcInput) => {
        const user = this.requireDm();
        const monsterId = this.validatePositiveId(id, 'ID do monstro/NPC');
        const existing = await this.deps.monsterNpcRepository.findById(monsterId);
        if (!existing) {
          throw new Error('Monstro ou NPC não encontrado.');
        }
        await this.requireCampaignOwner(existing.campaignId, user.id);

        const validated = this.deps.validationService.validateMonsterNpcInput(input);
        if (validated.campaignId !== existing.campaignId) {
          await this.requireCampaignOwner(validated.campaignId, user.id);
        }

        const updated = await this.deps.monsterNpcRepository.update(monsterId, validated);
        if (!updated) {
          throw new Error('Falha ao atualizar monstro/NPC.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.MONSTER_DELETE, async (_event, id: number) => {
      const user = this.requireDm();
      const monsterId = this.validatePositiveId(id, 'ID do monstro/NPC');
      const existing = await this.deps.monsterNpcRepository.findById(monsterId);
      if (!existing) {
        throw new Error('Monstro ou NPC não encontrado.');
      }
      await this.requireCampaignOwner(existing.campaignId, user.id);

      const deleted = await this.deps.monsterNpcRepository.delete(monsterId);
      if (!deleted) {
        throw new Error('Monstro ou NPC não encontrado para exclusão.');
      }
    });
  }

  private registerApiHandlers(): void {
    this.handle(
      IPC_CHANNELS.API_DND_SEARCH,
      async (_event, category: DndSearchCategory, query: string) => {
        this.requireUser();
        const safeQuery = this.deps.validationService.sanitizeText(query, 120, 'Termo de busca', true);
        return this.deps.dndRulesApiService.search(category, safeQuery);
      }
    );

    this.handle(
      IPC_CHANNELS.API_DND_DETAIL,
      async (_event, category: DndSearchCategory, index: string) => {
        this.requireUser();
        const safeIndex = this.deps.validationService.sanitizeText(index, 120, 'Índice D&D', false);
        return this.deps.dndRulesApiService.getDetail(category, safeIndex);
      }
    );

    this.handle(IPC_CHANNELS.API_TRANSLATE_EN_PT, async (_event, text: string) => {
      this.requireUser();
      const safeText = this.deps.validationService.sanitizeText(text, 5000, 'Texto para tradução', false);
      return this.deps.translationApiService.translateEnToPt(safeText);
    });

    this.handle(IPC_CHANNELS.API_WHATSAPP_GET_CONFIG, async () => {
      this.requireDm();
      return this.deps.whatsAppNotificationService.getMaskedConfig();
    });

    this.handle(
      IPC_CHANNELS.API_WHATSAPP_SET_CONFIG,
      async (_event, config: Partial<WhatsAppConfig>) => {
        this.requireDm();
        if (!config || typeof config !== 'object' || Array.isArray(config)) {
          throw new ValidationError('Configuração do WhatsApp inválida.');
        }

        const sanitizedConfig: Partial<WhatsAppConfig> = {};
        if (config.provider !== undefined) {
          sanitizedConfig.provider = this.deps.validationService.validateWhatsAppProvider(
            config.provider
          );
        }
        if (config.apiUrl !== undefined) {
          sanitizedConfig.apiUrl = this.deps.validationService.validateWhatsAppApiUrl(
            config.apiUrl
          );
        }

        this.deps.whatsAppNotificationService.setSessionConfig(sanitizedConfig);
        return this.deps.whatsAppNotificationService.getMaskedConfig();
      }
    );

    this.handle(
      IPC_CHANNELS.API_WHATSAPP_SEND_REMINDER,
      async (_event, payload: SendWhatsAppReminderPayload): Promise<WhatsAppSendResult[]> => {
        const user = this.requireDm();
        if (!payload || typeof payload !== 'object') {
          throw new ValidationError('Dados de envio do lembrete são obrigatórios.');
        }

        const campaignId = this.validatePositiveId(payload.campaignId, 'ID da campanha');
        const campaign = await this.requireCampaignOwner(campaignId, user.id);

        let sessionSummary: string | undefined;
        let sessionDateIso = campaign.nextSessionAt ?? '';
        const sessionId =
          payload.sessionId !== undefined && payload.sessionId !== null
            ? this.validatePositiveId(payload.sessionId, 'ID da sessão')
            : null;

        if (sessionId !== null) {
          const session = await this.deps.sessionRepository.findById(sessionId);
          if (!session || session.campaignId !== campaignId) {
            throw new Error('Sessão informada não pertence a esta campanha.');
          }
          sessionSummary = session.summary;
          sessionDateIso =
            session.status === 'AGENDADA'
              ? session.sessionDate
              : session.nextSessionDate ?? session.sessionDate;
        }

        const linkedPlayers = await this.deps.playerRepository.listByCampaign(campaignId);
        const activePlayers = linkedPlayers.filter((player) => player.isActive);
        if (activePlayers.length === 0) {
          throw new Error('Nenhum jogador ativo vinculado a esta campanha para notificar.');
        }

        const customMessage = payload.customMessage
          ? this.deps.validationService.sanitizeText(
              payload.customMessage,
              1500,
              'Mensagem personalizada',
              true
            )
          : '';

        const finalMessage =
          customMessage ||
          this.deps.whatsAppNotificationService.buildSessionReminderMessage(
            campaign.name,
            sessionDateIso,
            sessionSummary
          );

        for (const p of activePlayers) {
          if (p.callmebotApiKey) {
            this.trackDynamicSecret(p.callmebotApiKey);
          }
        }
        const results = await this.deps.whatsAppNotificationService.sendReminders(
          activePlayers.map((player) => ({
            id: player.playerId,
            playerId: player.playerId,
            playerName: player.playerName,
            whatsappPhone: player.whatsappPhone,
            callmebotApiKey: player.callmebotApiKey ?? null
          })),
          finalMessage
        );

        let hasSuccessfulDispatch = false;
        for (const result of results) {
          if (
            result.status === 'SENT' ||
            result.status === 'FALLBACK' ||
            result.status === 'LINK_GENERATED'
          ) {
            hasSuccessfulDispatch = true;
          }

          const providerLabel =
            result.providerUsed ?? (result.status === 'SENT' ? 'CALLMEBOT' : 'WA_ME_FALLBACK');
          await this.deps.notificationLogRepository.create({
            campaignId,
            playerId: result.playerId > 0 ? result.playerId : null,
            sessionId,
            channel: 'WHATSAPP',
            recipientPhone: result.phone,
            message: finalMessage,
            status: result.status,
            responseInfo: `${providerLabel}: ${result.detail}`
          });
        }

        if (sessionId !== null && hasSuccessfulDispatch) {
          await this.deps.sessionRepository.markReminderSent(sessionId, true);
        }

        return results;
      }
    );

    this.handle(IPC_CHANNELS.API_WHATSAPP_LOGS, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      if (user.role === 'DM') {
        return this.deps.notificationLogRepository.findByCampaign(safeCampaignId);
      }
      return this.deps.notificationLogRepository.findByCampaignForPlayerUser(
        safeCampaignId,
        user.id
      );
    });

    this.handle(IPC_CHANNELS.API_UTILITY_ATMOSPHERE, async (_event, cityName: string) => {
      this.requireUser();
      const safeCity = this.deps.validationService.sanitizeText(cityName, 120, 'Cidade/Região', false);
      return this.deps.utilityApiService.getAdventureAtmosphere(safeCity);
    });

    this.handle(
      IPC_CHANNELS.API_UTILITY_COINS,
      async (_event, pp: number, gp: number, ep: number, sp: number, cp: number) => {
        this.requireUser();
        const safePp = this.deps.validationService.validateCoinAmount(pp, 'Platina (PP)');
        const safeGp = this.deps.validationService.validateCoinAmount(gp, 'Ouro (GP)');
        const safeEp = this.deps.validationService.validateCoinAmount(ep, 'Electro (EP)');
        const safeSp = this.deps.validationService.validateCoinAmount(sp, 'Prata (SP)');
        const safeCp = this.deps.validationService.validateCoinAmount(cp, 'Cobre (CP)');
        return this.deps.utilityApiService.convertCurrency(safePp, safeGp, safeEp, safeSp, safeCp);
      }
    );

    this.handle(IPC_CHANNELS.API_CONFIG_GET, async () => {
      this.requireDm();
      return this.deps.apiConfigService.getMaskedConfig();
    });

    this.handle(
      IPC_CHANNELS.API_CONFIG_SAVE,
      async (_event, input: ApiIntegrationsUpdateInput) => {
        this.requireDm();
        const validated = this.deps.validationService.validateApiIntegrationsUpdateInput(input);
        const masked = this.deps.apiConfigService.saveConfig(validated);
        this.applyResolvedApiSecrets();
        return masked;
      }
    );

    this.handle(IPC_CHANNELS.API_CONFIG_RESET, async (_event, scope: ApiResetScope = 'all') => {
      this.requireDm();
      const safeScope = this.deps.validationService.validateApiResetScope(scope);
      const masked = this.deps.apiConfigService.resetConfig(safeScope);
      this.applyResolvedApiSecrets();
      return masked;
    });
  }

  private applyResolvedApiSecrets(): void {
    const resolved = this.deps.apiConfigService.loadEffectiveSecrets();
    if (resolved.freesoundApiKey) {
      this.trackDynamicSecret(resolved.freesoundApiKey);
    }
    this.deps.freesoundApiService.setApiKey(resolved.freesoundApiKey || undefined);
    this.deps.whatsAppNotificationService.setPersistentConfig(
      resolved.hasAppWhatsAppOverride ? resolved.whatsapp : null
    );
    this.deps.translationApiService.setContactEmail(
      resolved.translationContactEmail || undefined
    );
  }

  private registerAudioHandlers(): void {
    this.handle(IPC_CHANNELS.AUDIO_FREESOUND_STATUS, async () => {
      this.requireUser();
      return { configured: this.deps.freesoundApiService.isConfigured() };
    });

    this.handle(
      IPC_CHANNELS.AUDIO_SEARCH_FREESOUND,
      async (_event, query: string, maxDurationSec?: number, pageSize?: number) => {
        this.requireUser();
        const safeQuery = this.deps.validationService.sanitizeText(
          query,
          120,
          'Termo de busca de áudio',
          true
        );
        const safeDuration =
          maxDurationSec === undefined
            ? 30
            : this.deps.validationService.validateIntRange(
                maxDurationSec,
                1,
                300,
                'Duração máxima (segundos)'
              );
        const safePageSize =
          pageSize === undefined
            ? 15
            : this.deps.validationService.validateIntRange(pageSize, 1, 30, 'Limite de resultados');

        return this.deps.freesoundApiService.searchSounds(safeQuery, safeDuration, safePageSize);
      }
    );

    this.handle(
      IPC_CHANNELS.AUDIO_SELECT_LOCAL_FILES,
      async (): Promise<LocalAudioFileSelection[]> => {
        this.requireDm();

        const dialogOptions: OpenDialogOptions = {
          title: 'Selecionar arquivos de áudio da campanha',
          filters: [{ name: 'Áudio', extensions: ['mp3', 'ogg', 'wav', 'm4a'] }],
          properties: ['openFile', 'multiSelections']
        };

        const focusedWindow = BrowserWindow.getFocusedWindow();
        const result = focusedWindow
          ? await dialog.showOpenDialog(focusedWindow, dialogOptions)
          : await dialog.showOpenDialog(dialogOptions);

        if (result.canceled || result.filePaths.length === 0) {
          return [];
        }

        return result.filePaths.map((filePath) => ({
          title: path.basename(filePath, path.extname(filePath)) || 'Faixa Local',
          filePath
        }));
      }
    );

    this.handle(IPC_CHANNELS.AUDIO_LIST_BY_CAMPAIGN, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      return this.deps.campaignAudioRepository.findByCampaignId(safeCampaignId);
    });

    this.handle(
      IPC_CHANNELS.AUDIO_CREATE_TRACK,
      async (_event, input: CampaignAudioTrackInput) => {
        const user = this.requireDm();
        const validated = this.deps.validationService.validateCampaignAudioTrackInput(input);
        await this.requireCampaignOwner(validated.campaignId, user.id);
        return this.deps.campaignAudioRepository.create(validated);
      }
    );

    this.handle(IPC_CHANNELS.AUDIO_DELETE_TRACK, async (_event, id: number) => {
      const user = this.requireDm();
      const trackId = this.validatePositiveId(id, 'ID da faixa de áudio');
      const existing = await this.deps.campaignAudioRepository.findById(trackId);
      if (!existing) {
        throw new Error('Faixa de áudio não encontrada.');
      }
      await this.requireCampaignOwner(existing.campaignId, user.id);

      const deleted = await this.deps.campaignAudioRepository.delete(trackId);
      if (!deleted) {
        throw new Error('Faixa de áudio não encontrada para exclusão.');
      }
    });
  }

  private registerVttHandlers(): void {
    this.handle(IPC_CHANNELS.VTT_LIST_SCENES, async (_event, campaignId: number) => {
      const user = this.requireUser();
      const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
      await this.requireCampaignReadAccess(safeCampaignId, user);
      return this.deps.vttRepository.findScenesByCampaign(safeCampaignId);
    });

    this.handle(IPC_CHANNELS.VTT_CREATE_SCENE, async (_event, input: VttSceneInput) => {
      const user = this.requireDm();
      const validated = this.deps.validationService.validateVttSceneInput(input);
      await this.requireCampaignOwner(validated.campaignId, user.id);

      if (validated.mapImagePath) {
        validated.mapImagePath = this.resolveAuthorizedVttAssetPath(validated.mapImagePath);
      }

      return this.deps.vttRepository.createScene(validated);
    });

    this.handle(
      IPC_CHANNELS.VTT_UPDATE_SCENE,
      async (_event, id: number, input: VttSceneUpdateInput) => {
        const user = this.requireDm();
        const sceneId = this.validatePositiveId(id, 'ID da cena');
        const existing = await this.deps.vttRepository.findSceneById(sceneId);
        if (!existing) {
          throw new Error('Cena VTT não encontrada.');
        }
        await this.requireCampaignOwner(existing.campaignId, user.id);

        const validated = this.deps.validationService.validateVttSceneUpdateInput(input);
        if (validated.mapImagePath) {
          validated.mapImagePath = this.resolveAuthorizedVttAssetPath(validated.mapImagePath);
        }

        const updated = await this.deps.vttRepository.updateScene(sceneId, validated);
        if (!updated) {
          throw new Error('Cena VTT não encontrada.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.VTT_DELETE_SCENE, async (_event, id: number) => {
      const user = this.requireDm();
      const sceneId = this.validatePositiveId(id, 'ID da cena');
      const existing = await this.deps.vttRepository.findSceneById(sceneId);
      if (!existing) {
        throw new Error('Cena VTT não encontrada.');
      }
      await this.requireCampaignOwner(existing.campaignId, user.id);

      const deleted = await this.deps.vttRepository.deleteScene(sceneId);
      if (!deleted) {
        throw new Error('Cena VTT não encontrada para exclusão.');
      }
    });

    this.handle(
      IPC_CHANNELS.VTT_SET_ACTIVE_SCENE,
      async (_event, campaignId: number, sceneId: number) => {
        const user = this.requireDm();
        const safeCampaignId = this.validatePositiveId(campaignId, 'ID da campanha');
        const safeSceneId = this.validatePositiveId(sceneId, 'ID da cena');
        await this.requireCampaignOwner(safeCampaignId, user.id);

        const updated = await this.deps.vttRepository.setActiveScene(safeCampaignId, safeSceneId);
        if (!updated) {
          throw new Error('Cena VTT não encontrada para esta campanha.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.VTT_LIST_TOKENS, async (_event, sceneId: number) => {
      const user = this.requireUser();
      const safeSceneId = this.validatePositiveId(sceneId, 'ID da cena');
      const scene = await this.deps.vttRepository.findSceneById(safeSceneId);
      if (!scene) {
        throw new Error('Cena VTT não encontrada.');
      }
      await this.requireCampaignReadAccess(scene.campaignId, user);

      const includeHidden = user.role === 'DM';
      return this.deps.vttRepository.findTokensByScene(safeSceneId, includeHidden);
    });

    this.handle(IPC_CHANNELS.VTT_CREATE_TOKEN, async (_event, input: VttTokenInput) => {
      const user = this.requireDm();
      const validated = this.deps.validationService.validateVttTokenInput(input);
      const scene = await this.deps.vttRepository.findSceneById(validated.sceneId);
      if (!scene) {
        throw new Error('Cena VTT não encontrada.');
      }
      await this.requireCampaignOwner(scene.campaignId, user.id);

      if (validated.imagePath) {
        validated.imagePath = this.resolveAuthorizedVttAssetPath(validated.imagePath);
      }

      return this.deps.vttRepository.createToken(validated);
    });

    this.handle(
      IPC_CHANNELS.VTT_UPDATE_TOKEN,
      async (_event, id: number, input: VttTokenUpdateInput) => {
        const user = this.requireUser();
        const tokenId = this.validatePositiveId(id, 'ID do token');
        const existingToken = await this.deps.vttRepository.findTokenById(tokenId);
        if (!existingToken) {
          throw new Error('Token VTT não encontrado.');
        }

        const scene = await this.deps.vttRepository.findSceneById(existingToken.sceneId);
        if (!scene) {
          throw new Error('Cena VTT não encontrada.');
        }

        const validated = this.deps.validationService.validateVttTokenUpdateInput(input);

        if (user.role === 'DM') {
          await this.requireCampaignOwner(scene.campaignId, user.id);
          if (validated.imagePath) {
            validated.imagePath = this.resolveAuthorizedVttAssetPath(validated.imagePath);
          }
          const updated = await this.deps.vttRepository.updateToken(tokenId, validated);
          if (!updated) {
            throw new Error('Token VTT não encontrado.');
          }
          return updated;
        }

        // PLAYER: apenas tokens de seus próprios personagens, visíveis, e apenas x/y/rotation
        await this.requireCampaignReadAccess(scene.campaignId, user);
        if (
          existingToken.isHidden ||
          existingToken.tokenType !== 'CHARACTER' ||
          existingToken.referenceId === null
        ) {
          throw new AuthError(
            'Jogadores só podem movimentar tokens visíveis vinculados aos seus próprios personagens.'
          );
        }

        const character = await this.deps.characterRepository.findByIdWithItems(
          existingToken.referenceId
        );
        if (!character || character.campaignId !== scene.campaignId) {
          throw new AuthError('Personagem vinculado ao token não pertence a esta campanha.');
        }

        const ownsPlayer = await this.deps.playerRepository.isOwnedByUser(
          character.playerId,
          user.id,
          user.email
        );
        if (!ownsPlayer) {
          throw new AuthError('Você só pode movimentar os tokens dos seus próprios personagens.');
        }

        const allowedKeys = new Set(['x', 'y', 'rotation']);
        const requestedKeys = Object.keys(validated);
        const hasForbiddenField = requestedKeys.some((key) => !allowedKeys.has(key));
        if (hasForbiddenField) {
          throw new AuthError(
            'Jogadores podem atualizar apenas posição (x, y) e rotação de seus tokens.'
          );
        }

        const playerUpdate: VttTokenUpdateInput = {};
        if (validated.x !== undefined) {
          playerUpdate.x = validated.x;
        }
        if (validated.y !== undefined) {
          playerUpdate.y = validated.y;
        }
        if (validated.rotation !== undefined) {
          playerUpdate.rotation = validated.rotation;
        }

        const updated = await this.deps.vttRepository.updateToken(tokenId, playerUpdate);
        if (!updated) {
          throw new Error('Token VTT não encontrado.');
        }
        return updated;
      }
    );

    this.handle(IPC_CHANNELS.VTT_DELETE_TOKEN, async (_event, id: number) => {
      const user = this.requireDm();
      const tokenId = this.validatePositiveId(id, 'ID do token');
      const existingToken = await this.deps.vttRepository.findTokenById(tokenId);
      if (!existingToken) {
        throw new Error('Token VTT não encontrado.');
      }

      const scene = await this.deps.vttRepository.findSceneById(existingToken.sceneId);
      if (!scene) {
        throw new Error('Cena VTT não encontrada.');
      }
      await this.requireCampaignOwner(scene.campaignId, user.id);

      const deleted = await this.deps.vttRepository.deleteToken(tokenId);
      if (!deleted) {
        throw new Error('Token VTT não encontrado para exclusão.');
      }
    });

    this.handle(
      IPC_CHANNELS.VTT_IMPORT_IMAGE_ASSET,
      async (_event, category: VttAssetCategory): Promise<VttAssetImportResult | null> => {
        this.requireDm();
        const safeCategory = this.deps.validationService.validateVttAssetCategory(category);

        const dialogOptions: OpenDialogOptions = {
          title:
            safeCategory === 'maps'
              ? 'Selecionar imagem do mapa VTT'
              : 'Selecionar imagem de token VTT',
          filters: [{ name: 'Imagens VTT', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
          properties: ['openFile']
        };

        const focusedWindow = BrowserWindow.getFocusedWindow();
        const result = focusedWindow
          ? await dialog.showOpenDialog(focusedWindow, dialogOptions)
          : await dialog.showOpenDialog(dialogOptions);

        if (result.canceled || result.filePaths.length === 0) {
          return null;
        }

        const sourcePath = path.resolve(result.filePaths[0]);
        const ext = path.extname(sourcePath).toLowerCase();
        if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
          throw new ValidationError('Formato de imagem inválido. Use .png, .jpg, .jpeg ou .webp.');
        }

        const stats = await fs.promises.stat(sourcePath);
        if (!stats.isFile()) {
          throw new ValidationError('O caminho selecionado não é um arquivo válido.');
        }
        const maxAssetBytes = 25 * 1024 * 1024;
        if (stats.size > maxAssetBytes) {
          throw new ValidationError('A imagem selecionada excede o limite de 25 MB.');
        }

        const targetDir = path.join(this.getVttAssetsRootDir(), safeCategory);
        await fs.promises.mkdir(targetDir, { recursive: true });

        const rawBase = path.basename(sourcePath, ext);
        const safeSlug =
          rawBase
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 48) || 'asset';
        const fileName = `${safeSlug}-${crypto.randomUUID().slice(0, 8)}${ext}`;
        const destinationPath = path.resolve(targetDir, fileName);

        if (!destinationPath.startsWith(`${path.resolve(targetDir)}${path.sep}`)) {
          throw new ValidationError('Caminho de destino inválido para asset VTT.');
        }

        await fs.promises.copyFile(sourcePath, destinationPath);

        return {
          category: safeCategory,
          fileName,
          storedPath: destinationPath
        };
      }
    );
  }

  private getVttAssetsRootDir(): string {
    return path.resolve(app.getPath('userData'), 'vtt-assets');
  }

  private resolveAuthorizedVttAssetPath(rawAssetPath: string): string {
    const assetsRoot = this.getVttAssetsRootDir();
    const resolved = path.resolve(rawAssetPath);

    let canonicalRoot = assetsRoot;
    let canonicalTarget = resolved;
    try {
      if (fs.existsSync(assetsRoot)) {
        canonicalRoot = fs.realpathSync(assetsRoot);
      }
      if (fs.existsSync(resolved)) {
        canonicalTarget = fs.realpathSync(resolved);
      }
    } catch {
      throw new ValidationError('Caminho de imagem VTT inválido ou inacessível.');
    }

    const normRoot =
      process.platform === 'win32'
        ? `${canonicalRoot.toLowerCase()}${path.sep}`
        : `${canonicalRoot}${path.sep}`;
    const normTarget =
      process.platform === 'win32' ? canonicalTarget.toLowerCase() : canonicalTarget;

    if (!normTarget.startsWith(normRoot)) {
      throw new ValidationError(
        'Caminho de imagem VTT não autorizado. Importe a imagem pelo seletor do aplicativo.'
      );
    }
    return canonicalTarget;
  }

  private registerSystemSchemaHandlers(): void {
    this.handle(IPC_CHANNELS.SYSTEM_SCHEMA_LIST, async () => {
      this.requireUser();
      if (!this.deps.systemSchemaService) {
        throw new Error('Serviço de sistemas multi-sistema não configurado.');
      }
      return this.deps.systemSchemaService.listAll();
    });

    this.handle(IPC_CHANNELS.SYSTEM_SCHEMA_GET, async (_event, id: string) => {
      this.requireUser();
      if (!this.deps.systemSchemaService) {
        throw new Error('Serviço de sistemas multi-sistema não configurado.');
      }
      const schema = await this.deps.systemSchemaService.getById(id);
      if (!schema) {
        throw new Error('Sistema não encontrado.');
      }
      return schema;
    });

    this.handle(
      IPC_CHANNELS.SYSTEM_SCHEMA_CREATE,
      async (_event, input: SystemSchemaInput) => {
        const user = this.requireDm();
        if (!this.deps.systemSchemaService) {
          throw new Error('Serviço de sistemas multi-sistema não configurado.');
        }
        return this.deps.systemSchemaService.create(user.id, input);
      }
    );

    this.handle(
      IPC_CHANNELS.SYSTEM_SCHEMA_UPDATE,
      async (_event, id: string, input: SystemSchemaInput) => {
        this.requireDm();
        if (!this.deps.systemSchemaService) {
          throw new Error('Serviço de sistemas multi-sistema não configurado.');
        }
        return this.deps.systemSchemaService.update(id, input);
      }
    );

    this.handle(IPC_CHANNELS.SYSTEM_SCHEMA_DELETE, async (_event, id: string) => {
      this.requireDm();
      if (!this.deps.systemSchemaService) {
        throw new Error('Serviço de sistemas multi-sistema não configurado.');
      }
      await this.deps.systemSchemaService.delete(id);
    });

    this.handle(
      IPC_CHANNELS.SYSTEM_SCHEMA_DUPLICATE,
      async (_event, sourceId: string, newId: string, newName: string) => {
        const user = this.requireDm();
        if (!this.deps.systemSchemaService) {
          throw new Error('Serviço de sistemas multi-sistema não configurado.');
        }
        return this.deps.systemSchemaService.duplicate(user.id, sourceId, newId, newName);
      }
    );
  }

  private registerPluginHandlers(): void {
    this.handle(IPC_CHANNELS.PLUGIN_LIST, async () => {
      this.requireUser();
      if (!this.deps.pluginLoaderService) {
        throw new Error('Carregador de plugins não configurado.');
      }
      return this.deps.pluginLoaderService.getCatalog();
    });

    this.handle(IPC_CHANNELS.PLUGIN_RELOAD, async () => {
      this.requireDm();
      if (!this.deps.pluginLoaderService) {
        throw new Error('Carregador de plugins não configurado.');
      }
      return this.deps.pluginLoaderService.reload();
    });

    this.handle(IPC_CHANNELS.PLUGIN_IMPORT_JSON, async () => {
      this.requireDm();
      if (!this.deps.pluginLoaderService) {
        throw new Error('Carregador de plugins não configurado.');
      }

      const dialogOptions: OpenDialogOptions = {
        title: 'Importar pacote / plugin homebrew (.json)',
        filters: [{ name: 'Plugins JSON', extensions: ['json'] }],
        properties: ['openFile']
      };
      const focusedWindow = BrowserWindow.getFocusedWindow();
      const result = focusedWindow
        ? await dialog.showOpenDialog(focusedWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }

      return this.deps.pluginLoaderService.importPluginFile(result.filePaths[0]);
    });

    this.handle(IPC_CHANNELS.PLUGIN_OPEN_FOLDER, async () => {
      this.requireDm();
      if (!this.deps.pluginLoaderService) {
        throw new Error('Carregador de plugins não configurado.');
      }
      this.deps.pluginLoaderService.ensurePluginsDir();
      await shell.openPath(this.deps.pluginLoaderService.getPluginsDir());
    });
  }

  private registerSystemHandlers(): void {
    this.handle(IPC_CHANNELS.SYSTEM_OPEN_EXTERNAL, async (_event, rawUrl: string) => {
      this.requireUser();
      const cleanUrl = this.deps.validationService.sanitizeText(rawUrl, 2500, 'URL externa', false);
      let parsed: URL;
      try {
        parsed = new URL(cleanUrl);
      } catch {
        throw new ValidationError('URL externa inválida.');
      }

      if (parsed.protocol !== 'https:' || parsed.hostname !== 'wa.me') {
        throw new AuthError('Abertura externa permitida apenas para links oficiais https://wa.me/.');
      }

      await shell.openExternal(parsed.toString());
    });
  }

  private handle<TArgs extends unknown[], TResult>(
    channel: string,
    handler: (event: IpcMainInvokeEvent, ...args: TArgs) => Promise<TResult>
  ): void {
    ipcMain.handle(channel, async (event, ...args: unknown[]): Promise<IpcResult<TResult>> => {
      try {
        this.requireVerifiedSenderFrame(event);
        const data = await handler(event, ...(args as TArgs));
        return { success: true, data };
      } catch (error) {
        return {
          success: false,
          error: this.formatSafeError(error)
        };
      }
    });
  }

  private requireVerifiedSenderFrame(event: IpcMainInvokeEvent): void {
    const expectedEntry = this.deps.allowedEntryFilePath;
    if (!expectedEntry) {
      return;
    }

    const frameUrl = event?.senderFrame?.url;
    if (!frameUrl || typeof frameUrl !== 'string' || !frameUrl.startsWith('file://')) {
      throw new AuthError('Origem IPC não autorizada.');
    }

    try {
      const resolvedSender = path.resolve(fileURLToPath(frameUrl));
      const resolvedExpected = path.resolve(expectedEntry);
      const matches =
        process.platform === 'win32'
          ? resolvedSender.toLowerCase() === resolvedExpected.toLowerCase()
          : resolvedSender === resolvedExpected;
      if (!matches) {
        throw new AuthError('Frame de origem IPC não corresponde à janela principal.');
      }
    } catch (error) {
      if (error instanceof AuthError) {
        throw error;
      }
      throw new AuthError('Origem IPC inválida.');
    }
  }

  private sanitizePlayerForUser(player: PlayerDTO, user: UserDTO): PlayerDTO {
    const hasKey = Boolean(player.hasCallMeBotKey ?? player.callmebotApiKey?.trim());
    if (user.role === 'DM' || player.userId === user.id) {
      return { ...player, hasCallMeBotKey: hasKey };
    }
    const { callmebotApiKey: _redacted, ...rest } = player;
    return { ...rest, hasCallMeBotKey: hasKey };
  }

  private sanitizeCampaignPlayerForUser(
    player: CampaignPlayerDTO,
    user: UserDTO
  ): CampaignPlayerDTO {
    const hasKey = Boolean(player.hasCallMeBotKey ?? player.callmebotApiKey?.trim());
    if (user.role === 'DM') {
      return { ...player, hasCallMeBotKey: hasKey };
    }
    const { callmebotApiKey: _redacted, ...rest } = player;
    return { ...rest, hasCallMeBotKey: hasKey };
  }

  private trackDynamicSecret(secret: string | null | undefined): void {
    const trimmed = (secret ?? '').trim();
    if (trimmed.length >= 4) {
      this.dynamicSecrets.add(trimmed);
    }
  }

  private async requireDmPlayerAccess(
    campaignId: number,
    player: PlayerDTO,
    dmUserId: number
  ): Promise<void> {
    if (player.userId === dmUserId) {
      return;
    }
    const campaignPlayers = await this.deps.playerRepository.listByCampaign(campaignId);
    const isLinked = campaignPlayers.some((cp) => cp.playerId === player.id);
    if (!isLinked) {
      throw new AuthError(
        'O jogador selecionado não pertence ao seu cadastro nem está vinculado a esta campanha.'
      );
    }
  }

  private requireUser(): UserDTO {
    return this.deps.authService.requireAuthenticatedUser();
  }

  private requireDm(): UserDTO {
    const user = this.requireUser();
    if (user.role !== 'DM') {
      throw new AuthError('Ação restrita ao Mestre da Mesa (DM).');
    }
    return user;
  }

  private validatePositiveId(value: unknown, fieldName: string): number {
    return this.deps.validationService.validateIntRange(
      value,
      1,
      Number.MAX_SAFE_INTEGER,
      fieldName
    );
  }

  private async requireCampaignOwner(campaignId: number, userId: number): Promise<CampaignDTO> {
    const campaign = await this.deps.campaignRepository.findById(campaignId);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }
    if (campaign.userId !== userId) {
      throw new AuthError('Você não tem permissão para alterar esta campanha.');
    }
    return campaign;
  }

  private async requireCampaignReadAccess(campaignId: number, user: UserDTO): Promise<CampaignDTO> {
    const campaign = await this.deps.campaignRepository.findById(campaignId);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }
    const hasAccess = await this.deps.campaignRepository.userHasAccess(
      campaignId,
      user.id,
      user.role,
      user.email
    );
    if (!hasAccess) {
      throw new AuthError('Você não possui acesso a esta campanha.');
    }
    return campaign;
  }

  private async requirePlayerModifyAccess(playerId: number, user: UserDTO): Promise<void> {
    const player = await this.deps.playerRepository.findById(playerId);
    if (!player) {
      throw new Error('Jogador não encontrado.');
    }
    if (user.role === 'DM') {
      if (player.userId !== null && player.userId !== user.id) {
        throw new AuthError('Você não tem permissão para alterar este jogador.');
      }
      return;
    }

    const owns = await this.deps.playerRepository.isOwnedByUser(playerId, user.id, user.email);
    if (!owns) {
      throw new AuthError('Você só pode editar o seu próprio registro de jogador.');
    }
  }

  private async requireCharacterReadAccess(characterId: number, user: UserDTO): Promise<CharacterDTO> {
    const character = await this.deps.characterRepository.findByIdWithItems(characterId);
    if (!character) {
      throw new Error('Personagem não encontrado.');
    }
    await this.requireCampaignReadAccess(character.campaignId, user);
    if (user.role !== 'DM' && character.visibility === 'private_gm') {
      const ownsPlayer = await this.deps.playerRepository.isOwnedByUser(
        character.playerId,
        user.id,
        user.email
      );
      if (!ownsPlayer) {
        throw new AuthError('Esta ficha está marcada como privada do Mestre.');
      }
    }
    return character;
  }

  private async requireCharacterModifyAccess(
    characterId: number,
    user: UserDTO
  ): Promise<CharacterDTO> {
    const character = await this.deps.characterRepository.findByIdWithItems(characterId);
    if (!character) {
      throw new Error('Personagem não encontrado.');
    }

    if (user.role === 'DM') {
      await this.requireCampaignOwner(character.campaignId, user.id);
      return character;
    }

    await this.requireCampaignReadAccess(character.campaignId, user);
    const ownsPlayer = await this.deps.playerRepository.isOwnedByUser(
      character.playerId,
      user.id,
      user.email
    );
    if (!ownsPlayer) {
      throw new AuthError('Jogadores só podem alterar os próprios personagens.');
    }
    return character;
  }

  private formatSafeError(error: unknown): string {
    if (error instanceof AuthError || error instanceof ValidationError) {
      return this.redactSecrets(error.message);
    }
    if (error instanceof Error) {
      return this.redactSecrets(error.message);
    }
    return 'Erro interno inesperado ao processar requisição.';
  }

  private redactSecrets(text: string): string {
    let message = text;
    const secrets = new Set<string>(this.dynamicSecrets);
    if (process.env.DB_PASSWORD) secrets.add(process.env.DB_PASSWORD);
    if (process.env.FREESOUND_API_KEY) secrets.add(process.env.FREESOUND_API_KEY);
    try {
      const resolved = this.deps.apiConfigService.loadEffectiveSecrets();
      if (resolved.freesoundApiKey) {
        secrets.add(resolved.freesoundApiKey);
      }
    } catch {
      // Ignora erro ao carregar segredos durante formatação de erro
    }

    for (const secret of secrets) {
      if (secret && secret.length >= 4) {
        message = message.split(secret).join('***');
        const encoded = encodeURIComponent(secret);
        if (encoded !== secret) {
          message = message.split(encoded).join('***');
        }
      }
    }
    return message;
  }
}
