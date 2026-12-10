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
import { FreesoundApiService } from '../services/FreesoundApiService';
import { ValidationError, ValidationService } from '../services/ValidationService';
import { WhatsAppNotificationService } from '../services/WhatsAppNotificationService';
import { DndRulesHelper } from '../shared/DndRulesHelper';
import { UserDTO } from '../shared/types';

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
  assert.strictEqual(DndRulesHelper.getNextLevelXp(20), null);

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

    console.log('[TEST OK] Conexão MySQL remoto, 12 tabelas relacionais, sessions.status e schema VTT');
  } finally {
    await db.close();
  }
}

async function runAll(): Promise<void> {
  console.log('=== Executando Suíte Completa de Testes (Sprint 4) ===');
  testDnd5eRules();
  testDomainModels();
  testValidationSecurity();
  await testAuthAndWhatsAppSecurity();
  testApiConfigSecurity();
  testBuildArtifactsPresence();
  await testDatabaseConnectivity();
  console.log('=== TODOS OS TESTES PASSARAM COM SUCESSO! ===');
}

runAll().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido';
  console.error('[TEST FAIL]', message);
  process.exit(1);
});
