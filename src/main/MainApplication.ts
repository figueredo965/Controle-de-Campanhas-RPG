import { app, BrowserWindow, dialog, protocol, safeStorage } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseConnection } from '../database/DatabaseConnection';
import { SchemaManager } from '../database/SchemaManager';
import { CampaignAudioRepository } from '../repositories/CampaignAudioRepository';
import { CampaignRepository } from '../repositories/CampaignRepository';
import { CharacterRepository } from '../repositories/CharacterRepository';
import { MonsterNpcRepository } from '../repositories/MonsterNpcRepository';
import { NotificationLogRepository } from '../repositories/NotificationLogRepository';
import { PlayerRepository } from '../repositories/PlayerRepository';
import { SessionRepository } from '../repositories/SessionRepository';
import { SystemSchemaRepository } from '../repositories/SystemSchemaRepository';
import { UserRepository } from '../repositories/UserRepository';
import { VttRepository } from '../repositories/VttRepository';
import { AuthService } from '../services/AuthService';
import { ApiConfigService } from '../services/ApiConfigService';
import { DndRulesApiService } from '../services/DndRulesApiService';
import { FreesoundApiService } from '../services/FreesoundApiService';
import { PluginLoaderService } from '../services/PluginLoaderService';
import { SystemSchemaService } from '../services/SystemSchemaService';
import { TranslationApiService } from '../services/TranslationApiService';
import { UtilityApiService } from '../services/UtilityApiService';
import { ValidationService } from '../services/ValidationService';
import { WhatsAppNotificationService } from '../services/WhatsAppNotificationService';
import { IpcController } from './IpcController';

/**
 * Classe principal POO responsável pelo ciclo de vida do Electron,
 * inicialização do banco MySQL, injeção de dependências IPC e segurança da janela.
 */
export class MainApplication {
  private mainWindow: BrowserWindow | null = null;
  private ipcController: IpcController | null = null;
  private dbConnection: DatabaseConnection | null = null;

  private static schemeRegistered = false;

  private static registerCustomSchemes(): void {
    if (MainApplication.schemeRegistered) {
      return;
    }
    MainApplication.schemeRegistered = true;
    protocol.registerSchemesAsPrivileged([
      {
        scheme: 'vtt-asset',
        privileges: {
          standard: true,
          secure: true,
          supportFetchAPI: true,
          corsEnabled: true
        }
      }
    ]);
  }

  public async bootstrap(): Promise<void> {
    MainApplication.registerCustomSchemes();
    this.registerLifecycleEvents();
    await app.whenReady();

    try {
      this.registerVttAssetProtocol();
      await this.initializeBackend();
      await this.createMainWindow();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Falha ao inicializar aplicação.';
      dialog.showErrorBox('Erro de Inicialização — Controle de Campanhas D&D', detail);
      app.quit();
    }
  }

  private registerVttAssetProtocol(): void {
    const assetsRoot = path.resolve(app.getPath('userData'), 'vtt-assets');
    const mimeByExt: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp'
    };

    protocol.handle('vtt-asset', async (request) => {
      try {
        const parsed = new URL(request.url);
        const rawRelPath = decodeURIComponent(`${parsed.hostname}${parsed.pathname}`).replace(/^\/+/, '');
        if (!rawRelPath || rawRelPath.includes('..') || rawRelPath.includes('\0')) {
          return new Response('Forbidden', { status: 403 });
        }

        const candidatePath = path.resolve(assetsRoot, rawRelPath);
        const ext = path.extname(candidatePath).toLowerCase();
        const mimeType = mimeByExt[ext];
        if (!mimeType) {
          return new Response('Unsupported Media Type', { status: 415 });
        }

        if (!fs.existsSync(assetsRoot) || !fs.existsSync(candidatePath)) {
          return new Response('Not Found', { status: 404 });
        }

        const realRoot = await fs.promises.realpath(assetsRoot);
        const realTarget = await fs.promises.realpath(candidatePath);
        const normRoot =
          process.platform === 'win32'
            ? `${realRoot.toLowerCase()}${path.sep}`
            : `${realRoot}${path.sep}`;
        const normTarget = process.platform === 'win32' ? realTarget.toLowerCase() : realTarget;

        if (!normTarget.startsWith(normRoot)) {
          return new Response('Forbidden', { status: 403 });
        }

        const buffer = await fs.promises.readFile(realTarget);
        return new Response(new Uint8Array(buffer), {
          status: 200,
          headers: {
            'Content-Type': mimeType,
            'Cache-Control': 'private, max-age=3600',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      } catch {
        return new Response('Bad Request', { status: 400 });
      }
    });
  }

  private registerLifecycleEvents(): void {
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void this.createMainWindow();
      }
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });

    app.on('before-quit', () => {
      this.ipcController?.disposeHandlers();
      if (this.dbConnection) {
        void this.dbConnection.close();
        this.dbConnection = null;
      }
    });
  }

  private async initializeBackend(): Promise<void> {
    const db = DatabaseConnection.getInstance();
    this.dbConnection = db;

    const isConnected = await db.testConnection();
    if (!isConnected) {
      throw new Error(
        'Não foi possível conectar ao banco de dados MySQL configurado no .env. Verifique rede e credenciais.'
      );
    }

    const schemaManager = new SchemaManager(db);
    await schemaManager.initializeSchema();

    const userRepository = new UserRepository(db);
    const campaignRepository = new CampaignRepository(db);
    const playerRepository = new PlayerRepository(db);
    const characterRepository = new CharacterRepository(db);
    const sessionRepository = new SessionRepository(db);
    const monsterNpcRepository = new MonsterNpcRepository(db);
    const notificationLogRepository = new NotificationLogRepository(db);
    const campaignAudioRepository = new CampaignAudioRepository(db);
    const vttRepository = new VttRepository(db);
    const systemSchemaRepository = new SystemSchemaRepository(db);

    const validationService = new ValidationService();
    const pluginLoaderService = new PluginLoaderService({
      pluginsDir: path.join(app.getPath('userData'), 'plugins'),
      validationService
    });
    pluginLoaderService.reload();

    const systemSchemaService = new SystemSchemaService({
      repository: systemSchemaRepository,
      pluginLoader: pluginLoaderService,
      validationService,
      localFallbackFilePath: path.join(app.getPath('userData'), 'custom-systems-cache.json')
    });
    const authService = new AuthService(userRepository, validationService);
    const apiConfigService = new ApiConfigService({
      storageFilePath: path.join(app.getPath('userData'), 'api-credentials.json'),
      cryptoAdapter: {
        isAvailable: () => safeStorage.isEncryptionAvailable(),
        encrypt: (plainText: string) => safeStorage.encryptString(plainText).toString('base64'),
        decrypt: (cipherText: string) =>
          safeStorage.decryptString(Buffer.from(cipherText, 'base64'))
      }
    });
    const resolvedSecrets = apiConfigService.loadEffectiveSecrets();

    const dndRulesApiService = new DndRulesApiService({
      cacheFilePath: path.join(app.getPath('userData'), 'srd-cache.json')
    });
    const translationApiService = new TranslationApiService({
      contactEmail: resolvedSecrets.translationContactEmail || undefined
    });
    const whatsAppNotificationService = new WhatsAppNotificationService();
    if (resolvedSecrets.hasAppWhatsAppOverride) {
      whatsAppNotificationService.setPersistentConfig(resolvedSecrets.whatsapp);
    }
    const utilityApiService = new UtilityApiService();
    const freesoundApiService = new FreesoundApiService(
      resolvedSecrets.freesoundApiKey || process.env.FREESOUND_API_KEY
    );

    const allowedEntryFilePath = path.resolve(__dirname, '../renderer/index.html');
    this.ipcController = new IpcController({
      authService,
      validationService,
      apiConfigService,
      campaignRepository,
      playerRepository,
      characterRepository,
      sessionRepository,
      monsterNpcRepository,
      notificationLogRepository,
      campaignAudioRepository,
      vttRepository,
      dndRulesApiService,
      translationApiService,
      whatsAppNotificationService,
      utilityApiService,
      freesoundApiService,
      systemSchemaService,
      pluginLoaderService,
      allowedEntryFilePath
    });

    this.ipcController.registerHandlers();
  }

  private async createMainWindow(): Promise<void> {
    const rendererPath = path.resolve(__dirname, '../renderer/index.html');

    this.mainWindow = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 1024,
      minHeight: 700,
      title: 'Controle de Campanhas de D&D',
      backgroundColor: '#12141a',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false
      }
    });

    this.configureWindowSecurity(this.mainWindow, rendererPath);

    this.mainWindow.once('ready-to-show', () => {
      this.mainWindow?.show();
    });

    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });

    if (fs.existsSync(rendererPath)) {
      await this.mainWindow.loadFile(rendererPath);
    } else {
      const placeholderHtml = [
        '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">',
        '<title>Controle de Campanhas de D&D</title></head>',
        '<body style="background:#12141a;color:#f1f5f9;font-family:sans-serif;padding:2rem;">',
        '<h1>Camada Electron pronta (Sprint 2)</h1>',
        '<p>A interface visual Bootstrap (Sprint 3) ainda será gerada em src/renderer/.</p>',
        '</body></html>'
      ].join('');
      await this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(placeholderHtml)}`);
    }
  }

  private configureWindowSecurity(window: BrowserWindow, allowedEntryPath: string): void {
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    const resolvedEntry = path.resolve(allowedEntryPath).toLowerCase();
    window.webContents.on('will-navigate', (event, targetUrl) => {
      if (!targetUrl.startsWith('file://')) {
        event.preventDefault();
        return;
      }
      try {
        const resolvedTarget = path.resolve(fileURLToPath(targetUrl)).toLowerCase();
        if (resolvedTarget !== resolvedEntry) {
          event.preventDefault();
        }
      } catch {
        event.preventDefault();
      }
    });
  }
}
