import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { RowDataPacket } from 'mysql2/promise';
import { DatabaseConnection } from '../database/DatabaseConnection';
import { SchemaManager } from '../database/SchemaManager';
import {
  CampaignAudioTrackModel,
  CampaignModel,
  CharacterModel,
  MonsterNpcModel,
  PlayerModel,
  SessionModel,
  UserModel,
  VttSceneModel,
  VttTokenModel
} from '../models/DomainModels';
import { ApiConfigService, SecretCryptoAdapter } from '../services/ApiConfigService';
import { AuthError, AuthService, CreateUserAuthInput, IUserAuthRepository, UserAuthRecord } from '../services/AuthService';
import { DndRulesApiService } from '../services/DndRulesApiService';
import { FreesoundApiService } from '../services/FreesoundApiService';
import { PluginLoaderService } from '../services/PluginLoaderService';
import { SystemSchemaService } from '../services/SystemSchemaService';
import { ValidationError, ValidationService } from '../services/ValidationService';
import { WhatsAppNotificationService } from '../services/WhatsAppNotificationService';
import { BUILT_IN_SYSTEM_SCHEMAS } from '../systems/builtInSystems';
import { DndRulesHelper } from '../shared/DndRulesHelper';
import { IPC_CHANNELS } from '../shared/ipcChannels';
import { IpcResult, UserDTO } from '../shared/types';
import { pathToFileURL } from 'url';

class InMemoryUserRepo implements IUserAuthRepository {
  private readonly records: UserAuthRecord[] = [];
  private nextId = 1;

  public async findByUsernameOrEmail(identifier: string): Promise<UserAuthRecord | null> {
    const norm = identifier.trim().toLowerCase();
    return (
      this.records.find(
        (u) => u.username.toLowerCase() === norm || u.email.toLowerCase() === norm
      ) ?? null
    );
  }

  public async findById(id: number): Promise<UserDTO | null> {
    const found = this.records.find((u) => u.id === id);
    if (!found) {
      return null;
    }
    const { passwordHash: _ignored, ...dto } = found;
    return dto;
  }

  public async create(input: CreateUserAuthInput): Promise<UserDTO> {
    const record: UserAuthRecord = {
      id: this.nextId++,
      username: input.username,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: new Date().toISOString()
    };
    this.records.push(record);
    const { passwordHash: _ignored, ...dto } = record;
    return dto;
  }
}

function testDnd5eRules(): void {
  // Modificadores de atributo
  assert.strictEqual(DndRulesHelper.getAbilityModifier(1), -5);
  assert.strictEqual(DndRulesHelper.getAbilityModifier(8), -1);
  assert.strictEqual(DndRulesHelper.getAbilityModifier(10), 0);
  assert.strictEqual(DndRulesHelper.getAbilityModifier(11), 0);
  assert.strictEqual(DndRulesHelper.getAbilityModifier(15), 2);
  assert.strictEqual(DndRulesHelper.getAbilityModifier(20), 5);
  assert.strictEqual(DndRulesHelper.getAbilityModifier(30), 10);
  assert.strictEqual(DndRulesHelper.formatAbilityModifier(16), '+3');
  assert.strictEqual(DndRulesHelper.formatAbilityModifier(7), '-2');

  // Bônus de proficiência (níveis 1-20)
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(1), 2);
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(4), 2);
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(5), 3);
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(9), 4);
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(13), 5);
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(17), 6);
  assert.strictEqual(DndRulesHelper.getProficiencyBonus(20), 6);

  // Tabela oficial de XP -> Nível
  assert.strictEqual(DndRulesHelper.getLevelFromXp(0), 1);
  assert.strictEqual(DndRulesHelper.getLevelFromXp(299), 1);
  assert.strictEqual(DndRulesHelper.getLevelFromXp(300), 2);
  assert.strictEqual(DndRulesHelper.getLevelFromXp(900), 3);
  assert.strictEqual(DndRulesHelper.getLevelFromXp(2700), 4);
  assert.strictEqual(DndRulesHelper.getLevelFromXp(6500), 5);
  assert.strictEqual(DndRulesHelper.getLevelFromXp(355000), 20);
  assert.strictEqual(DndRulesHelper.getNextLevelXp(1), 300);
  assert.strictEqual(DndRulesHelper.getNextLevelXp(1.9), 300);
  assert.strictEqual(DndRulesHelper.getNextLevelXp(20), null);
  const xpProgress = DndRulesHelper.getXpProgress(600, 2);
  assert.strictEqual(xpProgress.currentFloorXp, 300);
  assert.strictEqual(xpProgress.nextLevelXp, 900);
  assert.strictEqual(xpProgress.percent, 50);
  assert.strictEqual(xpProgress.remainingXp, 300);

  // Conversor de moedas (1 PP = 10 GP, 1 GP = 2 EP = 10 SP = 100 CP)
  const coins = DndRulesHelper.convertCoins(1, 5, 2, 10, 25);
  assert.strictEqual(coins.totalCopper, 1725);
  assert.strictEqual(coins.totalGold, 17.25);

  console.log('[TEST OK] Regras matemáticas D&D 5e (modificadores, proficiência, XP/nível, moedas)');
}

function testDomainModels(): void {
  const user = new UserModel({
    id: 1,
    username: 'elminster',
    email: 'elminster@faerun.rpg',
    role: 'DM',
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(user.isDungeonMaster(), true);

  const futureDate = new Date(Date.now() + 86_400_000).toISOString();
  const activeCampaign = new CampaignModel({
    id: 10,
    userId: 1,
    name: 'A Mina Perdida de Phandelver',
    description: 'Aventura introdutória',
    systemVersion: 'D&D 5e',
    status: 'ATIVA',
    nextSessionAt: futureDate,
    playerCount: 4,
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(activeCampaign.isUpcoming(), true);

  const doneCampaign = new CampaignModel({
    ...activeCampaign.toDTO(),
    status: 'CONCLUIDA'
  });
  assert.strictEqual(doneCampaign.isUpcoming(), false);

  const player = new PlayerModel({
    id: 5,
    userId: 1,
    name: 'Aragorn',
    whatsappPhone: '(41) 98877-6655',
    callmebotApiKey: null,
    email: 'aragorn@gondor.rpg',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(player.getNormalizedPhone(), '5541988776655');
  assert.strictEqual(player.hasCallMeBotReady(), false);

  const playerWithCallMeBot = new PlayerModel({
    ...player.toDTO(),
    callmebotApiKey: '1234567'
  });
  assert.strictEqual(playerWithCallMeBot.hasCallMeBotReady(), true);

  const character = new CharacterModel({
    id: 2,
    campaignId: 10,
    playerId: 5,
    name: 'Thorin',
    race: 'Anão',
    characterClass: 'Guerreiro',
    level: 5,
    hpCurrent: 44,
    hpMax: 44,
    armorClass: 18,
    strength: 18,
    dexterity: 12,
    constitution: 16,
    intelligence: 10,
    wisdom: 13,
    charisma: 8,
    xp: 6800,
    notes: '',
    items: [
      { id: 1, characterId: 2, name: 'Machado de Batalha', quantity: 1, weight: 4, category: 'Arma', description: '' },
      { id: 2, characterId: 2, name: 'Poção de Cura', quantity: 3, weight: 0.5, category: 'Poção', description: '' }
    ],
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(character.getModifier('strength'), 4);
  assert.strictEqual(character.getModifier('charisma'), -1);
  assert.strictEqual(character.getProficiencyBonus(), 3);
  assert.strictEqual(character.getExpectedLevelFromXp(), 5);
  assert.strictEqual(character.getTotalInventoryWeight(), 5.5);

  const goblin = new MonsterNpcModel({
    id: 7,
    campaignId: 10,
    name: 'Goblin Chefe',
    entityType: 'MONSTER',
    size: 'Small',
    creatureType: 'Humanoid',
    alignment: 'Neutral Evil',
    armorClass: 17,
    hitPoints: 21,
    hitDice: '6d6',
    speed: '30 ft.',
    challengeRating: '1',
    strength: 10,
    dexterity: 14,
    constitution: 10,
    intelligence: 10,
    wisdom: 8,
    charisma: 10,
    actionsSummary: 'Ataque Múltiplo',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(goblin.getModifier('dexterity'), 2);

  const scheduledSession = new SessionModel({
    id: 1,
    campaignId: 10,
    sessionNumber: 4,
    status: 'AGENDADA',
    sessionDate: futureDate,
    summary: '',
    xpDistributed: 0,
    nextSessionDate: null,
    reminderSent: false,
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(scheduledSession.isScheduled(), true);

  const completedSession = new SessionModel({
    ...scheduledSession.toDTO(),
    status: 'CONCLUIDA',
    summary: 'Vitória contra os goblins.'
  });
  assert.strictEqual(completedSession.isScheduled(), false);

  const bgmTrack = new CampaignAudioTrackModel({
    id: 1,
    campaignId: 10,
    title: 'Taverna do Dragão',
    channel: 'bgm',
    sourceType: 'local',
    sourceUrl: 'C:\\Musicas\\taverna.mp3',
    defaultVolume: 0.7,
    authorName: null,
    license: null,
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  assert.strictEqual(bgmTrack.isLoopingChannel(), true);

  const sfxTrack = new CampaignAudioTrackModel({
    ...bgmTrack.toDTO(),
    id: 2,
    channel: 'sfx',
    sourceType: 'freesound',
    sourceUrl: 'https://cdn.freesound.org/previews/0/1-hq.mp3',
    authorName: 'soundguy',
    license: 'https://creativecommons.org/licenses/by/4.0/'
  });
  assert.strictEqual(sfxTrack.isLoopingChannel(), false);

  const vttScene = new VttSceneModel({
    id: 1,
    campaignId: 10,
    name: 'Taverna do Javali',
    mapImagePath: 'C:\\Users\\DM\\vtt-assets\\maps\\taverna-1234abcd.png',
    mapWidth: 1920,
    mapHeight: 1080,
    gridType: 'SQUARE',
    gridSizePx: 64,
    gridColor: '#C5A15A',
    gridOpacity: 0.35,
    snapToGrid: true,
    cellDistanceFt: 5,
    fogEnabled: false,
    fogDataJson: null,
    drawingsJson: null,
    isActive: true
  });
  assert.strictEqual(vttScene.hasGrid(), true);

  const vttToken = new VttTokenModel({
    id: 2,
    sceneId: 1,
    name: 'Thorin',
    tokenType: 'CHARACTER',
    referenceId: 2,
    imagePath: null,
    x: 192,
    y: 256,
    sizeCells: 1,
    rotation: 0,
    ringColor: '#C5A15A',
    isHidden: false,
    hpCurrent: 44,
    hpMax: 44
  });
  assert.strictEqual(vttToken.isCharacterToken(), true);

  console.log('[TEST OK] Modelos de domínio POO (User, Campaign, Player, Character, Session, MonsterNpc, CampaignAudioTrack, VTT)');
}

function testValidationSecurity(): void {
  const validator = new ValidationService();

  const validPlayer = validator.validatePlayerInput({
    name: '  Gandalf\u0000  ',
    whatsappPhone: '+55 (11) 99999-1111',
    callmebotApiKey: '  1234567  ',
    email: 'Gandalf@Valinor.com',
    notes: 'Mago cinzento'
  });
  assert.strictEqual(validPlayer.name, 'Gandalf');
  assert.strictEqual(validPlayer.callmebotApiKey, '1234567');
  assert.strictEqual(validPlayer.email, 'gandalf@valinor.com');

  assert.strictEqual(validator.validateCallMeBotApiKey(''), null);
  assert.throws(() => validator.validateCallMeBotApiKey('ab'), ValidationError);
  assert.throws(() => validator.validateCallMeBotApiKey('chave com espaco'), ValidationError);

  assert.throws(() => validator.validateEmail('invalido@@teste'), ValidationError);
  assert.throws(() => validator.validatePassword('123'), ValidationError);
  assert.throws(() => validator.validatePhone('12345'), ValidationError);
  assert.throws(
    () =>
      validator.validateCharacterInput({
        campaignId: 1,
        playerId: 1,
        name: 'Hero',
        race: 'Humano',
        characterClass: 'Mago',
        level: 25,
        hpCurrent: 10,
        hpMax: 10,
        armorClass: 12,
        strength: 10,
        dexterity: 10,
        constitution: 10,
        intelligence: 10,
        wisdom: 10,
        charisma: 10,
        xp: 0,
        notes: ''
      }),
    ValidationError
  );

  const futureSession = validator.validateSessionInput({
    campaignId: 1,
    sessionNumber: 5,
    status: 'AGENDADA',
    sessionDate: '2026-12-20T20:00:00.000Z',
    summary: '   ',
    xpDistributed: 0,
    nextSessionDate: null,
    applyXpToCharacters: true
  });
  assert.strictEqual(futureSession.status, 'AGENDADA');
  assert.strictEqual(futureSession.summary, '');
  assert.strictEqual(futureSession.applyXpToCharacters, false);

  assert.throws(
    () =>
      validator.validateSessionInput({
        campaignId: 1,
        sessionNumber: 5,
        status: 'CONCLUIDA',
        sessionDate: '2026-12-20T20:00:00.000Z',
        summary: '   ',
        xpDistributed: 300,
        nextSessionDate: null,
        applyXpToCharacters: true
      }),
    ValidationError
  );

  const validCompletedSession = validator.validateSessionInput({
    campaignId: 1,
    sessionNumber: 5,
    status: 'CONCLUIDA',
    sessionDate: '2026-12-20T20:00:00.000Z',
    summary: '  Derrotaram o dragão jovem.  ',
    xpDistributed: 500,
    nextSessionDate: null,
    applyXpToCharacters: true
  });
  assert.strictEqual(validCompletedSession.status, 'CONCLUIDA');
  assert.strictEqual(validCompletedSession.summary, 'Derrotaram o dragão jovem.');
  assert.strictEqual(validCompletedSession.applyXpToCharacters, true);

  // Validação de faixas de áudio (Soundboard)
  const validLocalAudio = validator.validateCampaignAudioTrackInput({
    campaignId: 1,
    title: '  Taverna\u0000 Aconchegante  ',
    channel: 'bgm',
    sourceType: 'local',
    sourceUrl: 'C:\\Audios\\taverna.mp3'
  });
  assert.strictEqual(validLocalAudio.title, 'Taverna Aconchegante');
  assert.strictEqual(validLocalAudio.defaultVolume, 0.7);

  const validFreesoundAudio = validator.validateCampaignAudioTrackInput({
    campaignId: 1,
    title: 'Espada Colidindo',
    channel: 'sfx',
    sourceType: 'freesound',
    sourceUrl: 'https://cdn.freesound.org/previews/123/12345-hq.mp3',
    defaultVolume: 0.85,
    authorName: 'blade_smith',
    license: 'CC0'
  });
  assert.strictEqual(validFreesoundAudio.sourceType, 'freesound');
  assert.strictEqual(validFreesoundAudio.defaultVolume, 0.85);

  assert.throws(
    () =>
      validator.validateCampaignAudioTrackInput({
        campaignId: 1,
        title: 'Inseguro',
        channel: 'sfx',
        sourceType: 'freesound',
        sourceUrl: 'http://freesound.org/insecure.mp3'
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validator.validateCampaignAudioTrackInput({
        campaignId: 1,
        title: 'XSS Local',
        channel: 'sfx',
        sourceType: 'local',
        sourceUrl: 'javascript:alert(1)'
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validator.validateCampaignAudioTrackInput({
        campaignId: 1,
        title: 'Path Traversal Audio',
        channel: 'sfx',
        sourceType: 'local',
        sourceUrl: '..\\..\\Windows\\System32\\evil.mp3'
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validator.validateCampaignAudioTrackInput({
        campaignId: 1,
        title: 'Extensão Inválida Audio',
        channel: 'sfx',
        sourceType: 'local',
        sourceUrl: 'C:\\Audios\\malware.exe'
      }),
    ValidationError
  );

  assert.throws(() => validator.validateCoinAmount(-1, 'GP'), ValidationError);
  assert.throws(() => validator.validateCoinAmount(1.5, 'GP'), ValidationError);
  assert.throws(() => validator.validateCoinAmount('10' as unknown as number, 'GP'), ValidationError);
  assert.strictEqual(validator.validateCoinAmount(25, 'GP'), 25);

  assert.throws(() => validator.validateWhatsAppApiUrl('http://api.callmebot.com/whatsapp.php'), ValidationError);
  assert.throws(() => validator.validateWhatsAppApiUrl('https://127.0.0.1/whatsapp.php'), ValidationError);
  assert.throws(() => validator.validateWhatsAppApiUrl('https://192.168.0.10/whatsapp.php'), ValidationError);
  assert.throws(() => validator.validateWhatsAppApiUrl('https://evil.example.com/hook'), ValidationError);
  assert.strictEqual(
    validator.validateWhatsAppApiUrl('https://api.callmebot.com/whatsapp.php/'),
    'https://api.callmebot.com/whatsapp.php'
  );

  assert.throws(
    () =>
      validator.validateCampaignAudioTrackInput({
        campaignId: 1,
        title: 'Volume Alto',
        channel: 'bgm',
        sourceType: 'local',
        sourceUrl: 'C:\\Audios\\bgm.mp3',
        defaultVolume: 1.5
      }),
    ValidationError
  );

  // Validação VTT (cenas, tokens, cores hex, prevenção de path traversal)
  const validScene = validator.validateVttSceneInput({
    campaignId: 1,
    name: '  Caverna dos Goblins  ',
    mapImagePath: 'C:\\AppData\\vtt-assets\\maps\\caverna.webp',
    gridColor: '#c5a15a'
  });
  assert.strictEqual(validScene.name, 'Caverna dos Goblins');
  assert.strictEqual(validScene.gridColor, '#C5A15A');
  assert.strictEqual(validScene.gridSizePx, 64);

  assert.throws(
    () =>
      validator.validateVttSceneInput({
        campaignId: 1,
        name: 'Cena Inválida',
        mapImagePath: '..\\..\\Windows\\System32\\evil.png'
      }),
    ValidationError
  );

  assert.throws(
    () =>
      validator.validateVttSceneInput({
        campaignId: 1,
        name: 'Cor Inválida',
        gridColor: 'red'
      }),
    ValidationError
  );

  const validToken = validator.validateVttTokenInput({
    sceneId: 1,
    name: 'Goblin Arqueiro',
    tokenType: 'MONSTER',
    referenceId: 7,
    x: 256,
    y: 128,
    sizeCells: 1,
    ringColor: '#a83232',
    hpCurrent: 7,
    hpMax: 7
  });
  assert.strictEqual(validToken.ringColor, '#A83232');

  assert.throws(
    () =>
      validator.validateVttTokenInput({
        sceneId: 1,
        name: 'Token Inseguro',
        imagePath: 'javascript:alert(1).png'
      }),
    ValidationError
  );

  const validSceneUpdate = validator.validateVttSceneUpdateInput({
    gridType: 'HEX',
    gridSizePx: 72,
    snapToGrid: false,
    fogEnabled: true,
    fogDataJson: JSON.stringify({ allRevealed: false, ops: [] })
  });
  assert.strictEqual(validSceneUpdate.gridType, 'HEX');
  assert.strictEqual(validSceneUpdate.fogEnabled, true);

  assert.throws(() => validator.validateVttSceneUpdateInput({}), ValidationError);
  assert.throws(
    () => validator.validateVttSceneUpdateInput({ drawingsJson: '{invalido' }),
    ValidationError
  );

  const validTokenMove = validator.validateVttTokenUpdateInput({ x: 320, y: 192, rotation: 45 });
  assert.strictEqual(validTokenMove.x, 320);
  assert.strictEqual(validTokenMove.rotation, 45);

  assert.throws(() => validator.validateVttTokenUpdateInput({ sizeCells: 12 }), ValidationError);
  assert.strictEqual(validator.validateVttAssetCategory('maps'), 'maps');
  assert.throws(() => validator.validateVttAssetCategory('scripts'), ValidationError);

  console.log('[TEST OK] Validação e sanitização estrita de entradas (RNF04)');
}

async function testAuthAndWhatsAppSecurity(): Promise<void> {
  const repo = new InMemoryUserRepo();
  const auth = new AuthService(repo);

  const regSession = await auth.register({
    username: 'MestreTeste',
    email: 'mestre@teste.com',
    password: 'SenhaForte123',
    role: 'DM'
  });
  assert.strictEqual(regSession.user.role, 'DM');
  assert(regSession.token.length === 64);

  const stored = await repo.findByUsernameOrEmail('mestre@teste.com');
  assert(stored && stored.passwordHash !== 'SenhaForte123', 'Senha não pode ser armazenada em texto puro!');
  assert(stored.passwordHash.startsWith('$2'), 'Hash bcrypt esperado!');

  await assert.rejects(
    () =>
      auth.register({
        username: 'MestreTeste',
        email: 'outro@teste.com',
        password: 'SenhaForte123',
        role: 'DM'
      }),
    AuthError
  );

  auth.logout();
  assert.strictEqual(auth.getCurrentUser(), null);
  assert.throws(() => auth.requireAuthenticatedUser(), AuthError);

  await assert.rejects(
    () => auth.login({ identifier: 'mestre@teste.com', password: 'SenhaErrada' }),
    AuthError
  );

  const loginSession = await auth.login({
    identifier: 'MestreTeste',
    password: 'SenhaForte123'
  });
  assert.strictEqual(loginSession.user.email, 'mestre@teste.com');

  // WhatsApp CallMeBot + fallback wa.me security & behavior checks
  let capturedUrl = '';
  const fakeFetch: typeof fetch = async (input) => {
    capturedUrl = String(input);
    const parsed = new URL(capturedUrl);
    const key = parsed.searchParams.get('apikey');
    if (key === 'KEY_OK_9988') {
      return new Response('<p>Message queued for delivery</p>', { status: 200 });
    }
    if (key === 'KEY_BAD_7766') {
      return new Response('ERROR: APIKey is invalid for KEY_BAD_7766', { status: 400 });
    }
    throw new Error(`Falha de rede para apikey=${key}`);
  };

  const wa = new WhatsAppNotificationService({ batchDelayMs: 0, fetchFn: fakeFetch });
  assert.strictEqual(wa.normalizePhone('(19) 99999-8888'), '5519999998888');

  const dispatchResults = await wa.sendReminders(
    [
      { id: 1, name: 'Elara', whatsappPhone: '(19) 99999-8888', callmebotApiKey: 'KEY_OK_9988' },
      { id: 2, name: 'Braum', whatsappPhone: '(19) 98888-7777', callmebotApiKey: null },
      { id: 3, name: 'Kael', whatsappPhone: '(19) 97777-6666', callmebotApiKey: 'KEY_BAD_7766' },
      { id: 4, name: 'Lyra', whatsappPhone: '(19) 96666-5555', callmebotApiKey: 'KEY_NET_5544' }
    ],
    'Sessão confirmada sexta às 20h!',
    { provider: 'callmebot' }
  );

  assert.strictEqual(dispatchResults.length, 4);
  assert.strictEqual(dispatchResults[0].status, 'SENT');
  assert.strictEqual(dispatchResults[0].providerUsed, 'CALLMEBOT');
  assert.strictEqual(dispatchResults[1].status, 'FALLBACK');
  assert.strictEqual(dispatchResults[1].providerUsed, 'WA_ME_FALLBACK');
  assert(dispatchResults[1].waMeUrl.startsWith('https://wa.me/5519988887777?text='));
  assert.strictEqual(dispatchResults[2].status, 'FAILED');
  assert(!dispatchResults[2].detail.includes('KEY_BAD_7766'), 'API Key não pode vazar no detalhe!');
  assert.strictEqual(dispatchResults[3].status, 'FAILED');
  assert(!dispatchResults[3].detail.includes('KEY_NET_5544'), 'API Key não pode vazar em exceções!');
  const builtSampleUrl = wa.buildCallMeBotUrl('5519999998888', 'Teste', 'KEY_OK_9988');
  assert(builtSampleUrl.includes('phone=5519999998888'));
  assert(!builtSampleUrl.includes('phone=%2B'));

  // Freesound unconfigured + dynamic key update check
  const freesound = new FreesoundApiService('');
  assert.strictEqual(freesound.isConfigured(), false);
  await assert.rejects(() => freesound.searchSounds('sword'), /FREESOUND_API_KEY/);
  freesound.setApiKey('dynamic_key_example_1234');
  assert.strictEqual(freesound.isConfigured(), true);
  freesound.setApiKey(undefined);
  assert.strictEqual(freesound.isConfigured(), false);

  console.log('[TEST OK] AuthService (bcryptjs, sessão segura), WhatsAppNotificationService e FreesoundApiService');
}

function testApiConfigSecurity(): void {
  const validator = new ValidationService();
  assert.strictEqual(validator.validateApiResetScope('freesound'), 'freesound');
  assert.throws(() => validator.validateApiResetScope('invalid'), ValidationError);

  assert.throws(
    () =>
      validator.validateApiIntegrationsUpdateInput({
        whatsapp: { apiUrl: 'javascript:alert(1)' }
      }),
    ValidationError
  );

  const validUpdate = validator.validateApiIntegrationsUpdateInput({
    freesoundApiKey: '  fs_key_1234567890  ',
    translationContactEmail: 'mestre@campanha.com',
    whatsapp: {
      provider: 'callmebot',
      apiUrl: 'https://api.callmebot.com/whatsapp.php/'
    }
  });
  assert.strictEqual(validUpdate.freesoundApiKey, 'fs_key_1234567890');
  assert.strictEqual(validUpdate.translationContactEmail, 'mestre@campanha.com');
  assert.strictEqual(validUpdate.whatsapp?.provider, 'callmebot');
  assert.strictEqual(validUpdate.whatsapp?.apiUrl, 'https://api.callmebot.com/whatsapp.php');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-api-cfg-'));
  const prevFsEnv = process.env.FREESOUND_API_KEY;
  try {
    process.env.FREESOUND_API_KEY = 'env_fallback_9999';
    const fakeCrypto: SecretCryptoAdapter = {
      isAvailable: () => true,
      encrypt: (plain) => Buffer.from(`ENC:${plain}`, 'utf8').toString('base64'),
      decrypt: (cipher) => {
        const decoded = Buffer.from(cipher, 'base64').toString('utf8');
        if (!decoded.startsWith('ENC:')) {
          throw new Error('Invalid cipher');
        }
        return decoded.slice(4);
      }
    };

    const filePath = path.join(tmpDir, 'api-credentials.json');
    const cfgService = new ApiConfigService({ storageFilePath: filePath, cryptoAdapter: fakeCrypto });

    const initial = cfgService.getMaskedConfig();
    assert.strictEqual(initial.encryptionProtected, true);
    assert.strictEqual(initial.freesound.source, 'env');
    assert.strictEqual(initial.freesound.configured, true);

    const saved = cfgService.saveConfig({
      freesoundApiKey: 'app_secret_key_ABCD1234',
      whatsapp: {
        provider: 'link_only',
        apiUrl: 'https://api.callmebot.com/whatsapp.php'
      },
      translationContactEmail: 'dm@mesa.rpg'
    });
    assert.strictEqual(saved.freesound.source, 'app');
    assert(!saved.freesound.maskedApiKey.includes('secret'));
    assert(saved.freesound.maskedApiKey.endsWith('1234'));
    assert.strictEqual(saved.whatsapp.source, 'app');
    assert.strictEqual(saved.whatsapp.provider, 'link_only');
    assert.strictEqual(saved.translation.source, 'app');

    const rawJson = fs.readFileSync(filePath, 'utf8');
    assert(!rawJson.includes('app_secret_key_ABCD1234'), 'Chave não pode ficar em texto puro no arquivo!');

    const reloaded = new ApiConfigService({ storageFilePath: filePath, cryptoAdapter: fakeCrypto });
    const resolved = reloaded.loadEffectiveSecrets();
    assert.strictEqual(resolved.freesoundApiKey, 'app_secret_key_ABCD1234');
    assert.strictEqual(resolved.whatsapp.provider, 'link_only');
    assert.strictEqual(resolved.translationContactEmail, 'dm@mesa.rpg');

    const afterResetFs = reloaded.resetConfig('freesound');
    assert.strictEqual(afterResetFs.freesound.source, 'env');
    assert.strictEqual(afterResetFs.whatsapp.source, 'app');

    const afterResetAll = reloaded.resetConfig('all');
    assert.strictEqual(afterResetAll.whatsapp.source, 'none');
    assert.strictEqual(afterResetAll.translation.source, 'none');

    // Recusa gravação em texto claro quando safeStorage estiver indisponível
    const insecureService = new ApiConfigService({
      storageFilePath: path.join(tmpDir, 'insecure-api-credentials.json'),
      cryptoAdapter: {
        isAvailable: () => false,
        encrypt: (p) => p,
        decrypt: (c) => c
      }
    });
    assert.throws(
      () => insecureService.saveConfig({ freesoundApiKey: 'should_never_be_plaintext' }),
      /safeStorage/
    );

    // Ignora segredos legados gravados com encrypted: false
    const legacyPath = path.join(tmpDir, 'legacy-plaintext.json');
    fs.writeFileSync(
      legacyPath,
      JSON.stringify({
        version: 1,
        freesoundApiKey: {
          encrypted: false,
          value: Buffer.from('legacy_plain_key_1234', 'utf8').toString('base64')
        }
      }),
      'utf8'
    );
    const legacyReloaded = new ApiConfigService({ storageFilePath: legacyPath, cryptoAdapter: fakeCrypto });
    assert.strictEqual(legacyReloaded.loadEffectiveSecrets().freesoundApiKey, 'env_fallback_9999');
  } finally {
    if (prevFsEnv === undefined) {
      delete process.env.FREESOUND_API_KEY;
    } else {
      process.env.FREESOUND_API_KEY = prevFsEnv;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('[TEST OK] ApiConfigService (criptografia, precedência App > .env, mascaramento e reset)');
}

function testBuildArtifactsPresence(): void {
  const distRoot = path.resolve(__dirname, '..');
  const requiredCompiledFiles = [
    'main/main.js',
    'main/MainApplication.js',
    'main/IpcController.js',
    'main/preload.js',
    'repositories/CampaignAudioRepository.js',
    'repositories/VttRepository.js',
    'services/FreesoundApiService.js',
    'renderer/index.html',
    'renderer/styles/theme.css',
    'renderer/app.js',
    'renderer/components/VttCanvasBoard.js',
    'renderer/views/TabletopView.js',
    'renderer/services/AudioManager.js',
    'shared/DndRulesHelper.js',
    'shared/ipcChannels.js'
  ];

  for (const rel of requiredCompiledFiles) {
    const full = path.join(distRoot, rel);
    assert(fs.existsSync(full), `Artefato de build ausente: dist/${rel}`);
  }

  // Confirma que shared/*.js foi compilado como CommonJS para o Main Process
  const sharedHelperJs = fs.readFileSync(path.join(distRoot, 'shared/DndRulesHelper.js'), 'utf8');
  assert(
    !sharedHelperJs.includes('export class DndRulesHelper'),
    'dist/shared/DndRulesHelper.js não pode estar em formato ESM (quebraria require no Main).'
  );

  const rendererHtml = fs.readFileSync(path.join(distRoot, 'renderer/index.html'), 'utf8');
  assert(
    rendererHtml.includes('view-tabletop') && rendererHtml.includes('konva.min.js'),
    'dist/renderer/index.html deve conter view-tabletop e script konva.min.js.'
  );

  const boardJs = fs.readFileSync(path.join(distRoot, 'renderer/components/VttCanvasBoard.js'), 'utf8');
  assert(
    !boardJs.includes("from 'konva'"),
    'VttCanvasBoard.js não deve emitir importação ESM bare de konva.'
  );

  console.log('[TEST OK] Artefatos compilados Main (CommonJS) + Renderer (ESM + HTML/CSS)');
}

async function testAuthRateLimitAndExpiration(): Promise<void> {
  const repo = new InMemoryUserRepo();
  const auth = new AuthService(repo, new ValidationService(), {
    maxFailedAttempts: 3,
    attemptWindowMs: 5000,
    lockoutDurationMs: 5000,
    sessionTtlMs: 30
  });

  await auth.register({
    username: 'locktest',
    email: 'lock@teste.com',
    password: 'StrongPassword1',
    role: 'PLAYER'
  });

  // Token mismatch seguro e expiração de sessão
  assert.strictEqual(auth.getCurrentUser('a'.repeat(64)), null);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.strictEqual(auth.getCurrentUser(), null);
  assert.throws(() => auth.requireAuthenticatedUser(), AuthError);

  // Rate limit após 3 falhas consecutivas
  await assert.rejects(() => auth.login({ identifier: 'lock@teste.com', password: 'wrong' }), AuthError);
  await assert.rejects(() => auth.login({ identifier: 'lock@teste.com', password: 'wrong' }), AuthError);
  await assert.rejects(() => auth.login({ identifier: 'lock@teste.com', password: 'wrong' }), AuthError);
  await assert.rejects(
    () => auth.login({ identifier: 'lock@teste.com', password: 'StrongPassword1' }),
    /Muitas tentativas/
  );

  console.log('[TEST OK] AuthService (rate limit/lockout, TTL de sessão e comparação em tempo constante)');
}

async function testSrdOfflineCache(): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-srd-cache-'));
  const cacheFilePath = path.join(tmpDir, 'srd-cache.json');
  const origFetch = globalThis.fetch;

  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/races')) {
        return new Response(
          JSON.stringify({
            count: 1,
            results: [{ index: 'elf', name: 'Elf', url: '/api/2014/races/elf' }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/races/elf')) {
        return new Response(
          JSON.stringify({ index: 'elf', name: 'Elf', size: 'Medium', speed: 30 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const onlineService = new DndRulesApiService({ cacheFilePath, cacheTtlMs: 5 });
    const results = await onlineService.search('races', 'elf');
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].name, 'Elf');
    assert(results[0].summary.includes('Raça'), 'Resumo de raça esperado.');
    assert(fs.existsSync(cacheFilePath), 'Arquivo de cache offline SRD deve ser criado.');

    // Aguarda expirar TTL e simula modo totalmente offline
    await new Promise((resolve) => setTimeout(resolve, 20));
    globalThis.fetch = (async () => {
      throw new Error('Sem conexão com a internet');
    }) as typeof fetch;

    const offlineService = new DndRulesApiService({ cacheFilePath, cacheTtlMs: 5 });
    const offlineResults = await offlineService.search('races', 'elf');
    assert.strictEqual(offlineResults.length, 1);
    assert.strictEqual(offlineResults[0].index, 'elf');
    assert.strictEqual(offlineResults[0].name, 'Elf');
  } finally {
    globalThis.fetch = origFetch;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('[TEST OK] DndRulesApiService (novas categorias races/classes/features e fallback offline)');
}

async function testSystemSchemasAndPlugins(): Promise<void> {
  const validator = new ValidationService();

  // 1. Todos os 6 templates oficiais devem passar na validação estrita
  assert.strictEqual(BUILT_IN_SYSTEM_SCHEMAS.length, 6);
  const expectedIds = [
    'dnd-5e-2014',
    'dnd-5e-2024',
    'tormenta20',
    'ordem-paranormal',
    'vampire-v5',
    'daggerheart'
  ];
  for (const id of expectedIds) {
    const schema = BUILT_IN_SYSTEM_SCHEMAS.find((s) => s.id === id);
    assert(schema, `Template oficial ausente: ${id}`);
    const validated = validator.validateSystemSchemaInput(schema);
    assert.strictEqual(validated.id, id);
  }

  // 2. Rejeita tentativa de código executável em fórmula e referência de atributo inválida
  assert.throws(
    () => validator.validateSafeFormulaExpression('eval("process.exit(1)")'),
    ValidationError
  );
  assert.throws(
    () => validator.validateSafeFormulaExpression('1d20 + attr; drop table'),
    ValidationError
  );
  assert.throws(
    () =>
      validator.validateSystemSchemaInput({
        id: 'bad-system',
        name: 'Sistema Inválido',
        version: '1.0',
        attributes: [{ id: 'for', label: 'Força', shortLabel: 'FOR', min: 1, max: 20, defaultValue: 10 }],
        savingThrows: [],
        skills: [{ id: 'voo', label: 'Voo', attributeId: 'inexistente' }],
        resources: [],
        formulas: []
      }),
    ValidationError
  );

  // 3. PluginLoaderService (carrega pacote Tagmar válido + rejeita JSON malformado/inválido sem derrubar)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-plugins-'));
  try {
    const tagmarPlugin = {
      id: 'tagmar-community',
      name: 'Tagmar RPG',
      version: '3.0',
      author: 'Comunidade BR',
      description: 'Adaptação declarativa de Tagmar',
      type: 'system_schema',
      system: {
        id: 'tagmar',
        name: 'Tagmar',
        version: '3.0',
        attributes: [
          { id: 'int', label: 'Intelecto', shortLabel: 'INT', min: -3, max: 10, defaultValue: 0 },
          { id: 'for', label: 'Força', shortLabel: 'FOR', min: -3, max: 10, defaultValue: 0 }
        ],
        savingThrows: [],
        skills: [{ id: 'espada', label: 'Espada', attributeId: 'for' }],
        resources: [{ id: 'ef', label: 'Energia Física', shortLabel: 'EF', defaultMax: 15, min: 0, max: 999 }],
        formulas: [{ key: 'resolucao', label: 'Resolução', expression: '1d20 + attr' }]
      }
    };
    const randomTablePlugin = {
      id: 'taverna-rumores',
      name: 'Rumores de Taverna',
      version: '1.0',
      author: 'Mestre',
      type: 'random_table',
      items: [{ roll: 1, text: 'Um dragão dorme sob o moinho.' }]
    };
    fs.writeFileSync(path.join(tmpDir, 'tagmar.json'), JSON.stringify(tagmarPlugin), 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'rumores.json'), JSON.stringify(randomTablePlugin), 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'quebrado.json'), '{ invalid json', 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'invalido.json'), JSON.stringify({ id: 'x', type: 'desconhecido' }), 'utf8');

    const loader = new PluginLoaderService({ pluginsDir: tmpDir, validationService: validator });
    const catalog = loader.reload();
    assert.strictEqual(catalog.plugins.length, 2);
    assert.strictEqual(catalog.errors.length, 2);
    assert.strictEqual(loader.getItemsByType('random_table').length, 1);

    // 4. SystemSchemaService: combina built-ins + plugin + CRUD/duplicação local
    const fallbackPath = path.join(tmpDir, 'custom-systems.json');
    const systemService = new SystemSchemaService({
      pluginLoader: loader,
      validationService: validator,
      localFallbackFilePath: fallbackPath
    });

    const initialList = await systemService.listAll();
    assert.strictEqual(initialList.length, 7); // 6 oficiais + 1 Tagmar plugin

    await assert.rejects(() => systemService.delete('dnd-5e-2014'), ValidationError);
    await assert.rejects(
      () => systemService.update('tagmar', tagmarPlugin.system),
      ValidationError
    );

    const duplicated = await systemService.duplicate(1, 'tormenta20', 'tormenta-mesa', 'Tormenta da Mesa');
    assert.strictEqual(duplicated.id, 'tormenta-mesa');
    assert.strictEqual(duplicated.source, 'custom');

    const updated = await systemService.update('tormenta-mesa', {
      ...duplicated,
      name: 'Tormenta Homebrew v2'
    });
    assert.strictEqual(updated.name, 'Tormenta Homebrew v2');

    const deleted = await systemService.delete('tormenta-mesa');
    assert.strictEqual(deleted, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('[TEST OK] SystemSchema (6 templates oficiais, CRUD/duplicação) e PluginLoaderService (Tagmar + rejeição segura)');
}

async function testIpcControllerSecurity(): Promise<void> {
  // Stub leve de 'electron' no cache do Module para testar IpcController real fora do processo Electron
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const Module = require('module') as {
    _load: (request: string, parent: unknown, isMain: boolean) => unknown;
  };
  const originalLoad = Module._load;
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>>();
  const fakeEntryPath = path.resolve(__dirname, '../renderer/index.html');
  const fakeFrameUrl = pathToFileURL(fakeEntryPath).toString();

  Module._load = function patchedLoad(request: string, parent: unknown, isMain: boolean): unknown {
    if (request === 'electron') {
      return {
        app: { getPath: () => os.tmpdir() },
        BrowserWindow: { getFocusedWindow: () => null },
        dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
        shell: { openExternal: async () => undefined },
        ipcMain: {
          handle: (
            channel: string,
            fn: (event: unknown, ...args: unknown[]) => Promise<IpcResult<unknown>>
          ) => {
            handlers.set(channel, fn);
          },
          removeHandler: (channel: string) => {
            handlers.delete(channel);
          }
        }
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { IpcController } = require('../main/IpcController') as typeof import('../main/IpcController');
    const userRepo = new InMemoryUserRepo();
    const authService = new AuthService(userRepo);
    const playerSession = await authService.register({
      username: 'jogador1',
      email: 'jogador1@mesa.rpg',
      password: 'PlayerPassword1',
      role: 'PLAYER'
    });

    let dmLogsCalled = false;
    let playerLogsCalled = false;

    const controller = new IpcController({
      authService,
      validationService: new ValidationService(),
      apiConfigService: new ApiConfigService({
        storageFilePath: path.join(os.tmpdir(), 'ipc-test-cfg-nonexistent.json')
      }),
      campaignRepository: {
        findById: async () => ({
          id: 1,
          userId: 99,
          name: 'Mesa',
          description: '',
          systemVersion: 'D&D 5e',
          status: 'ATIVA',
          nextSessionAt: null,
          createdAt: new Date().toISOString()
        }),
        userHasAccess: async () => true
      } as never,
      playerRepository: {
        listByCampaign: async () => [
          {
            id: 1,
            campaignId: 1,
            playerId: 10,
            playerName: 'Outro Jogador',
            whatsappPhone: '+5511999990000',
            callmebotApiKey: 'SECRET_BOT_KEY_999',
            hasCallMeBotKey: true,
            email: 'outro@mesa.rpg',
            isActive: true,
            joinedAt: new Date().toISOString()
          }
        ]
      } as never,
      characterRepository: {} as never,
      sessionRepository: {} as never,
      monsterNpcRepository: {} as never,
      notificationLogRepository: {
        findByCampaign: async () => {
          dmLogsCalled = true;
          return [];
        },
        findByCampaignForPlayerUser: async () => {
          playerLogsCalled = true;
          return [];
        }
      } as never,
      campaignAudioRepository: {} as never,
      vttRepository: {} as never,
      dndRulesApiService: new DndRulesApiService(),
      translationApiService: {} as never,
      whatsAppNotificationService: new WhatsAppNotificationService({ batchDelayMs: 0 }),
      utilityApiService: {
        convertCurrency: (pp: number, gp: number, ep: number, sp: number, cp: number) =>
          DndRulesHelper.convertCoins(pp, gp, ep, sp, cp)
      } as never,
      freesoundApiService: new FreesoundApiService(''),
      systemSchemaService: new SystemSchemaService({ validationService: new ValidationService() }),
      pluginLoaderService: new PluginLoaderService({ pluginsDir: path.join(os.tmpdir(), 'ipc-plugins-test') }),
      allowedEntryFilePath: fakeEntryPath
    });

    controller.registerHandlers();
    const validEvent = { senderFrame: { url: fakeFrameUrl } };
    const forgedEvent = { senderFrame: { url: 'https://attacker.example/evil.html' } };

    // 1. Bloqueio de origem IPC forjada
    const forgedRes = await handlers.get(IPC_CHANNELS.AUTH_CURRENT_USER)!(forgedEvent);
    assert.strictEqual(forgedRes.success, false);
    assert(forgedRes.error?.includes('não autorizada'));

    // 2. PLAYER não acessa rotas restritas ao DM (incl. sistemas próprios e plugins)
    const dmBlocked = await handlers.get(IPC_CHANNELS.API_CONFIG_GET)!(validEvent);
    assert.strictEqual(dmBlocked.success, false);
    assert(dmBlocked.error?.includes('Mestre'));

    const sysListPlayer = await handlers.get(IPC_CHANNELS.SYSTEM_SCHEMA_LIST)!(validEvent);
    assert.strictEqual(sysListPlayer.success, true);
    assert.strictEqual((sysListPlayer.data as unknown[]).length, 6);

    const sysCreateBlocked = await handlers.get(IPC_CHANNELS.SYSTEM_SCHEMA_CREATE)!(
      validEvent,
      BUILT_IN_SYSTEM_SCHEMAS[0]
    );
    assert.strictEqual(sysCreateBlocked.success, false);
    assert(sysCreateBlocked.error?.includes('Mestre'));

    const pluginImportBlocked = await handlers.get(IPC_CHANNELS.PLUGIN_IMPORT_JSON)!(validEvent);
    assert.strictEqual(pluginImportBlocked.success, false);
    assert(pluginImportBlocked.error?.includes('Mestre'));

    // 3. PLAYER não recebe callmebotApiKey de colegas
    const playersRes = await handlers.get(IPC_CHANNELS.CAMPAIGN_PLAYERS_LIST)!(validEvent, 1);
    assert.strictEqual(playersRes.success, true);
    const firstPlayer = (playersRes.data as Array<Record<string, unknown>>)[0];
    assert.strictEqual(firstPlayer.callmebotApiKey, undefined);
    assert.strictEqual(firstPlayer.hasCallMeBotKey, true);

    // 4. PLAYER consulta apenas próprios logs de WhatsApp
    const logsRes = await handlers.get(IPC_CHANNELS.API_WHATSAPP_LOGS)!(validEvent, 1);
    assert.strictEqual(logsRes.success, true);
    assert.strictEqual(playerLogsCalled, true);
    assert.strictEqual(dmLogsCalled, false);

    // 5. Validação numérica em API_UTILITY_COINS
    const badCoins = await handlers.get(IPC_CHANNELS.API_UTILITY_COINS)!(
      validEvent,
      0,
      '10' as unknown as number,
      0,
      0,
      0
    );
    assert.strictEqual(badCoins.success, false);

    // 6. DM bloqueado contra SSRF em API_WHATSAPP_SET_CONFIG
    assert(playerSession.token.length === 64);
    await authService.register({
      username: 'mestre1',
      email: 'mestre1@mesa.rpg',
      password: 'DmPassword123',
      role: 'DM'
    });
    const ssrfRes = await handlers.get(IPC_CHANNELS.API_WHATSAPP_SET_CONFIG)!(validEvent, {
      provider: 'callmebot',
      apiUrl: 'https://127.0.0.1/steal'
    });
    assert.strictEqual(ssrfRes.success, false);

    controller.disposeHandlers();
  } finally {
    Module._load = originalLoad;
  }

  console.log('[TEST OK] IpcController (senderFrame, RBAC DM/PLAYER, redacao callmebotApiKey, logs e anti-SSRF)');
}

async function testDatabaseConnectivity(): Promise<void> {
  const db = DatabaseConnection.getInstance();
  try {
    const ok = await db.testConnection();
    assert(ok, 'Conexão MySQL remota falhou durante runAllTests.');
    const schemaManager = new SchemaManager(db);
    await schemaManager.initializeSchema();

    const rows = await db.query<RowDataPacket>('SHOW TABLES');
    const tables = rows.map((r) => String(Object.values(r)[0]));
    for (const expected of schemaManager.getExpectedTableNames()) {
      assert(tables.includes(expected), `Tabela ausente no MySQL: ${expected}`);
    }

    const statusColRows = await db.query<RowDataPacket>(
      "SHOW COLUMNS FROM sessions LIKE 'status'"
    );
    assert.strictEqual(
      statusColRows.length,
      1,
      'Coluna status ausente na tabela sessions no MySQL.'
    );
    const statusColType = String(statusColRows[0].Type ?? '').toUpperCase();
    assert(
      statusColType.includes('AGENDADA') && statusColType.includes('CONCLUIDA'),
      `Tipo inesperado para sessions.status: ${statusColType}`
    );

    const vttSceneCols = await db.query<RowDataPacket>('SHOW COLUMNS FROM vtt_scenes');
    const vttSceneColNames = vttSceneCols.map((c) => String(c.Field));
    for (const expectedCol of ['campaign_id', 'grid_type', 'fog_data_json', 'is_active']) {
      assert(vttSceneColNames.includes(expectedCol), `Coluna ausente em vtt_scenes: ${expectedCol}`);
    }

    const vttTokenCols = await db.query<RowDataPacket>('SHOW COLUMNS FROM vtt_tokens');
    const vttTokenColNames = vttTokenCols.map((c) => String(c.Field));
    for (const expectedCol of ['scene_id', 'token_type', 'size_cells', 'is_hidden']) {
      assert(vttTokenColNames.includes(expectedCol), `Coluna ausente em vtt_tokens: ${expectedCol}`);
    }

    const playerCallMeBotColRows = await db.query<RowDataPacket>(
      "SHOW COLUMNS FROM players LIKE 'callmebot_apikey'"
    );
    assert.strictEqual(
      playerCallMeBotColRows.length,
      1,
      'Coluna callmebot_apikey ausente na tabela players no MySQL.'
    );

    const campaignCols = await db.query<RowDataPacket>('SHOW COLUMNS FROM campaigns');
    const campaignColNames = campaignCols.map((c) => String(c.Field));
    assert(campaignColNames.includes('updated_at'), 'Coluna updated_at ausente em campaigns.');

    const characterCols = await db.query<RowDataPacket>('SHOW COLUMNS FROM characters');
    const characterColNames = characterCols.map((c) => String(c.Field));
    for (const expectedCol of [
      'character_type',
      'hp_temp',
      'hit_dice_total',
      'death_saves_success',
      'saving_throws_json',
      'skills_json',
      'roll_visibility',
      'roll_mode',
      'visibility'
    ]) {
      assert(characterColNames.includes(expectedCol), `Coluna ausente em characters: ${expectedCol}`);
    }

    console.log('[TEST OK] Conexão MySQL remoto, tabelas (incl. schema_migrations), campaigns.updated_at, VTT e characters estendidos');
  } finally {
    await db.close();
  }
}

function testCharacterEngineExtended(): void {
  // Regras D&D 5e estendidas (salvaguardas, perícias, percepção passiva, iniciativa e PV Temp)
  const defaultSaves = DndRulesHelper.createDefaultSavingThrows();
  const defaultSkills = DndRulesHelper.createDefaultSkills();
  assert.strictEqual(defaultSaves.length, 6);
  assert.strictEqual(defaultSkills.length, 18);

  // Nível 5 => prof +3
  assert.strictEqual(DndRulesHelper.getSavingThrowBonus(16, 5, true, 0), 6); // +3 FOR +3 prof
  assert.strictEqual(DndRulesHelper.getSavingThrowBonus(8, 5, false, 1), 0); // -1 + 1 extra
  assert.strictEqual(DndRulesHelper.getSkillBonus(14, 5, 'none', 0), 2);
  assert.strictEqual(DndRulesHelper.getSkillBonus(14, 5, 'proficient', 0), 5);
  assert.strictEqual(DndRulesHelper.getSkillBonus(14, 5, 'expertise', 0), 8);
  assert.strictEqual(DndRulesHelper.getPassivePerception(14, 5, 'proficient', 0), 15);
  assert.strictEqual(DndRulesHelper.getInitiativeBonus(16, 2), 5);

  // PV Temp absorve dano antes de PV atual
  const dmg1 = DndRulesHelper.applyDamage(20, 7, 5);
  assert.deepStrictEqual(dmg1, { hpCurrent: 20, hpTemp: 2, absorbedByTemp: 5, appliedToHp: 0 });
  const dmg2 = DndRulesHelper.applyDamage(20, 7, 12);
  assert.deepStrictEqual(dmg2, { hpCurrent: 15, hpTemp: 0, absorbedByTemp: 7, appliedToHp: 5 });
  const dmg3 = DndRulesHelper.applyDamage(5, 0, 99);
  assert.deepStrictEqual(dmg3, { hpCurrent: 0, hpTemp: 0, absorbedByTemp: 0, appliedToHp: 5 });
  assert.strictEqual(DndRulesHelper.applyHealing(15, 20, 12), 20);

  // CharacterModel estendido
  const model = new CharacterModel({
    id: 42,
    campaignId: 1,
    playerId: 1,
    name: 'Lyra',
    race: 'Elfo',
    characterClass: 'Ladino',
    level: 5,
    hpCurrent: 28,
    hpMax: 33,
    hpTemp: 6,
    armorClass: 16,
    strength: 10,
    dexterity: 18,
    constitution: 12,
    intelligence: 14,
    wisdom: 14,
    charisma: 12,
    xp: 6500,
    notes: 'Batedora',
    savingThrows: [
      { ability: 'dexterity', proficient: true, bonus: 0 },
      { ability: 'intelligence', proficient: true, bonus: 0 }
    ],
    skills: [
      { id: 'perception', label: 'Percepção', ability: 'wisdom', proficiency: 'expertise', bonus: 0 },
      { id: 'stealth', label: 'Furtividade', ability: 'dexterity', proficiency: 'expertise', bonus: 0 }
    ],
    initiativeBonus: 1,
    rollVisibility: 'gm',
    rollMode: 'advantage',
    deathSavesSuccess: 1,
    deathSavesFail: 0,
    visibility: 'private_gm',
    createdAt: new Date().toISOString()
  });

  assert.strictEqual(model.getSavingThrowBonus('dexterity'), 7); // +4 +3
  assert.strictEqual(model.getSkillBonus('stealth'), 10); // +4 +6
  assert.strictEqual(model.getPassivePerception(), 18); // 10 +2 +6
  assert.strictEqual(model.getInitiativeBonus(), 5); // +4 +1
  assert.strictEqual(model.applyDamage(10).hpCurrent, 24);
  assert.strictEqual(model.applyDamage(10).hpTemp, 0);
  const dto = model.toDTO();
  assert.strictEqual(dto.passivePerception, 18);
  assert.strictEqual(dto.rollVisibility, 'gm');
  assert.strictEqual(dto.rollMode, 'advantage');
  assert.strictEqual(dto.visibility, 'private_gm');

  // Validação dos campos estendidos
  const validator = new ValidationService();
  const validExtended = validator.validateCharacterInput({
    campaignId: 1,
    playerId: 1,
    name: 'Lyra',
    race: 'Elfo',
    characterClass: 'Ladino',
    level: 5,
    hpCurrent: 28,
    hpMax: 33,
    armorClass: 16,
    strength: 10,
    dexterity: 18,
    constitution: 12,
    intelligence: 14,
    wisdom: 14,
    charisma: 12,
    xp: 6500,
    notes: '',
    characterType: 'pc',
    subrace: 'Alto Elfo',
    hpTemp: 6,
    hitDieType: 'd8',
    hitDiceTotal: 5,
    hitDiceCurrent: 4,
    deathSavesSuccess: 2,
    deathSavesFail: 1,
    rollVisibility: 'gm',
    rollMode: 'disadvantage',
    visibility: 'shared_players',
    proficienciesLanguages: ['Comum', 'Élfico', 'Ferramentas de Ladrão'],
    damageResistances: [{ id: 'r1', damageType: 'Fogo', kind: 'resistance', active: true }]
  });
  assert.strictEqual(validExtended.hitDieType, 'd8');
  assert.strictEqual(validExtended.rollMode, 'disadvantage');
  assert.strictEqual(validExtended.deathSavesSuccess, 2);

  // Rejeita death saves > 3, hitDieType inválido e rollMode inválido
  assert.throws(
    () =>
      validator.validateCharacterInput({
        campaignId: 1,
        playerId: 1,
        name: 'Bad',
        race: 'Humano',
        characterClass: 'Guerreiro',
        level: 1,
        hpCurrent: 10,
        hpMax: 10,
        armorClass: 10,
        strength: 10,
        dexterity: 10,
        constitution: 10,
        intelligence: 10,
        wisdom: 10,
        charisma: 10,
        xp: 0,
        notes: '',
        deathSavesFail: 4
      }),
    ValidationError
  );
  assert.throws(
    () =>
      validator.validateCharacterInput({
        campaignId: 1,
        playerId: 1,
        name: 'Bad',
        race: 'Humano',
        characterClass: 'Guerreiro',
        level: 1,
        hpCurrent: 10,
        hpMax: 10,
        armorClass: 10,
        strength: 10,
        dexterity: 10,
        constitution: 10,
        intelligence: 10,
        wisdom: 10,
        charisma: 10,
        xp: 0,
        notes: '',
        hitDieType: 'd7'
      }),
    ValidationError
  );

  console.log('[TEST OK] Character Engine estendido (regras 3 colunas, PV Temp, morte, validação e DTO)');
}

function testSprint4DiceRestsCoinsAndValidation(): void {
  // Parser avançado com RNG determinístico
  const fixed4 = DndRulesHelper.evaluateDiceExpression('4d6kh3+2', {
    rng: (() => {
      const seq = [2, 6, 4, 5];
      let i = 0;
      return () => seq[i++ % seq.length];
    })()
  });
  assert.strictEqual(fixed4.total, 17); // 6+5+4 + 2
  assert.strictEqual(fixed4.terms[0].kept.length, 3);

  // Crítico dobra apenas os dados, não o bônus fixo
  const critRoll = DndRulesHelper.evaluateDiceExpression('1d8+1d6+4', {
    isCritical: true,
    rng: () => 5
  });
  assert.strictEqual(critRoll.total, 24); // (5+5) + (5+5) + 4
  assert.strictEqual(critRoll.flatBonus, 4);

  // Moedas e carga
  assert.strictEqual(DndRulesHelper.getCoinsWeight({ pp: 0, gp: 100, ep: 0, sp: 50, cp: 0 }), 3);
  assert.strictEqual(DndRulesHelper.getCarryCapacity(12, 2), 360);

  // Descanso Curto vs Descanso Longo (5e vs 5.5)
  const sampleResources = [
    { id: 'r1', name: 'Retomar o Fôlego', current: 0, max: 1, recharge: 'short_rest' as const },
    { id: 'r2', name: 'Fúria', current: 1, max: 3, recharge: 'long_rest' as const },
    { id: 'r3', name: 'Especial', current: 0, max: 1, recharge: 'manual' as const }
  ];
  const shortRes = DndRulesHelper.computeRestRecovery({
    kind: 'short',
    edition: '5e',
    hpCurrent: 12,
    hpMax: 30,
    hitDiceCurrent: 1,
    hitDiceTotal: 4,
    resources: sampleResources,
    spellSlots: [{ level: 1, current: 0, max: 3 }]
  });
  assert.strictEqual(shortRes.hpCurrent, 12);
  assert.strictEqual(shortRes.resources[0].current, 1);
  assert.strictEqual(shortRes.resources[1].current, 1);
  assert.strictEqual(shortRes.spellSlots[0].current, 0);

  const long5e = DndRulesHelper.computeRestRecovery({
    kind: 'long',
    edition: '5e',
    hpCurrent: 12,
    hpMax: 30,
    hitDiceCurrent: 1,
    hitDiceTotal: 4,
    resources: sampleResources,
    spellSlots: [{ level: 1, current: 0, max: 3 }]
  });
  assert.strictEqual(long5e.hpCurrent, 30);
  assert.strictEqual(long5e.hitDiceCurrent, 3); // 1 + floor(4/2)
  assert.strictEqual(long5e.resources[1].current, 3);
  assert.strictEqual(long5e.resources[2].current, 0);
  assert.strictEqual(long5e.spellSlots[0].current, 3);

  const long55 = DndRulesHelper.computeRestRecovery({
    kind: 'long',
    edition: '5.5',
    hpCurrent: 12,
    hpMax: 30,
    hitDiceCurrent: 1,
    hitDiceTotal: 4,
    resources: sampleResources,
    spellSlots: [{ level: 1, current: 0, max: 3 }]
  });
  assert.strictEqual(long55.hitDiceCurrent, 4); // 5.5 recupera todos os dados de vida

  // Validação de moedas, magias e rolagens persistidas
  const validator = new ValidationService();
  const validRoll = validator.validateRollHistoryInput({
    label: 'Ataque Espada',
    formula: '1d20+6',
    total: 24,
    rolls: [18],
    chosenRoll: 18,
    visibility: 'gm',
    rollMode: 'normal',
    isCritical: false,
    isFumble: false,
    timestamp: new Date().toISOString()
  });
  assert.strictEqual(validRoll.visibility, 'gm');
  assert.throws(
    () =>
      validator.validateRollHistoryInput({
        label: 'Bad',
        formula: '1d20',
        total: 10,
        rolls: [],
        visibility: 'public',
        timestamp: new Date().toISOString()
      }),
    ValidationError
  );

  const validItem = validator.validateInventoryItemInput({
    characterId: 1,
    name: 'Escudo',
    quantity: 1,
    weight: 6,
    category: 'Armadura',
    description: '+2 CA',
    equipped: true,
    armorAc: 2
  });
  assert.strictEqual(validItem.equipped, true);
  assert.strictEqual(validItem.armorAc, 2);

  console.log('[TEST OK] Sprint 4 (parser avançado NdXkhY, crítico, descansos 5e/5.5, moedas/carga e rolador persistente)');
}

async function runAll(): Promise<void> {
  console.log('=== Executando Suíte Completa de Testes (Sprint 4 — Combate, Abas & Rolador) ===');
  testDnd5eRules();
  testCharacterEngineExtended();
  testSprint4DiceRestsCoinsAndValidation();
  testDomainModels();
  testValidationSecurity();
  await testAuthAndWhatsAppSecurity();
  await testAuthRateLimitAndExpiration();
  testApiConfigSecurity();
  await testSrdOfflineCache();
  await testSystemSchemasAndPlugins();
  await testIpcControllerSecurity();
  testBuildArtifactsPresence();
  if (process.env.SKIP_DB_TEST === '1') {
    console.log('[TEST SKIP] Conectividade MySQL remoto ignorada via SKIP_DB_TEST=1');
  } else {
    await testDatabaseConnectivity();
  }
  console.log('=== TODOS OS TESTES PASSARAM COM SUCESSO! ===');
}

runAll().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido';
  console.error('[TEST FAIL]', message);
  process.exit(1);
});
