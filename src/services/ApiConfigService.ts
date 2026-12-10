import fs from 'fs';
import path from 'path';
import {
  ApiConfigSource,
  ApiIntegrationsConfigDTO,
  ApiIntegrationsUpdateInput,
  ApiResetScope,
  WhatsAppConfig,
  WhatsAppProvider
} from '../shared/types';

export interface SecretCryptoAdapter {
  isAvailable(): boolean;
  encrypt(plainText: string): string;
  decrypt(cipherText: string): string;
}

interface StoredSecret {
  encrypted: boolean;
  value: string;
}

interface StoredWhatsAppRecord {
  provider?: WhatsAppProvider;
  apiUrl?: string;
  apiToken?: StoredSecret;
  phoneNumberId?: string;
  instanceName?: string;
}

interface StoredApiConfigFile {
  version: number;
  freesoundApiKey?: StoredSecret;
  whatsapp?: StoredWhatsAppRecord;
  translationContactEmail?: string;
}

export interface ResolvedApiSecrets {
  freesoundApiKey: string;
  whatsapp: WhatsAppConfig;
  hasAppWhatsAppOverride: boolean;
  translationContactEmail: string;
}

export interface ApiConfigServiceOptions {
  storageFilePath: string;
  cryptoAdapter?: SecretCryptoAdapter;
}

const VALID_WHATSAPP_PROVIDERS: readonly WhatsAppProvider[] = [
  'cloud_api',
  'evolution',
  'callmebot',
  'link_only'
];

/**
 * Serviço POO responsável por armazenar e resolver configurações e chaves de API
 * localmente no diretório do usuário (`userData`) com criptografia via `safeStorage`,
 * garantindo precedência `App > .env > Não configurado` e sigilo total no Renderer.
 */
export class ApiConfigService {
  private readonly storageFilePath: string;
  private readonly cryptoAdapter?: SecretCryptoAdapter;
  private stored: StoredApiConfigFile;

  constructor(options: ApiConfigServiceOptions) {
    this.storageFilePath = options.storageFilePath;
    this.cryptoAdapter = options.cryptoAdapter;
    this.stored = this.readStoredFile();
  }

  public isEncryptionProtected(): boolean {
    return Boolean(this.cryptoAdapter?.isAvailable());
  }

  /**
   * Resolve os valores reais efetivos apenas para consumo interno no processo Main.
   */
  public loadEffectiveSecrets(): ResolvedApiSecrets {
    const envFreesound = (process.env.FREESOUND_API_KEY ?? '').trim();
    const appFreesound = this.unwrapSecret(this.stored.freesoundApiKey);
    const freesoundApiKey = appFreesound || envFreesound;

    const envWa = this.readEnvWhatsApp();
    const appWa = this.stored.whatsapp;
    const hasAppWhatsAppOverride = Boolean(appWa && this.hasAnyWhatsAppField(appWa));

    const appWaToken = this.unwrapSecret(appWa?.apiToken);
    const whatsapp: WhatsAppConfig = {
      provider: this.normalizeProvider(appWa?.provider ?? envWa.provider),
      apiUrl: (appWa?.apiUrl ?? envWa.apiUrl).trim(),
      apiToken: (appWaToken || envWa.apiToken).trim(),
      phoneNumberId: (appWa?.phoneNumberId ?? envWa.phoneNumberId).trim(),
      instanceName: (appWa?.instanceName ?? envWa.instanceName).trim()
    };

    const envEmail = (process.env.MYMEMORY_CONTACT_EMAIL ?? '').trim();
    const appEmail =
      this.stored.translationContactEmail !== undefined
        ? this.stored.translationContactEmail.trim()
        : undefined;
    const translationContactEmail = appEmail !== undefined && appEmail !== '' ? appEmail : envEmail;

    return {
      freesoundApiKey,
      whatsapp,
      hasAppWhatsAppOverride,
      translationContactEmail
    };
  }

  /**
   * Retorna exclusivamente status, origem e versões mascaradas para exibição segura na UI.
   */
  public getMaskedConfig(): ApiIntegrationsConfigDTO {
    const envFreesound = (process.env.FREESOUND_API_KEY ?? '').trim();
    const appFreesound = this.unwrapSecret(this.stored.freesoundApiKey);
    const effectiveFreesound = appFreesound || envFreesound;
    const freesoundSource: ApiConfigSource = appFreesound
      ? 'app'
      : envFreesound
        ? 'env'
        : 'none';

    const envWa = this.readEnvWhatsApp();
    const appWa = this.stored.whatsapp;
    const effective = this.loadEffectiveSecrets();
    const waHasApp = Boolean(appWa && this.hasAnyWhatsAppField(appWa));
    const waHasEnv = Boolean(
      envWa.provider !== 'link_only' ||
        envWa.apiUrl ||
        envWa.apiToken ||
        envWa.phoneNumberId ||
        envWa.instanceName
    );
    const whatsappSource: ApiConfigSource = waHasApp ? 'app' : waHasEnv ? 'env' : 'none';

    const envEmail = (process.env.MYMEMORY_CONTACT_EMAIL ?? '').trim();
    const appEmail = (this.stored.translationContactEmail ?? '').trim();
    const translationSource: ApiConfigSource = appEmail ? 'app' : envEmail ? 'env' : 'none';

    return {
      encryptionProtected: this.isEncryptionProtected(),
      freesound: {
        configured: effectiveFreesound.length > 0,
        maskedApiKey: this.maskSecret(effectiveFreesound),
        source: freesoundSource
      },
      whatsapp: {
        provider: effective.whatsapp.provider,
        apiUrl: effective.whatsapp.apiUrl,
        hasToken: effective.whatsapp.apiToken.length > 0,
        maskedApiToken: this.maskSecret(effective.whatsapp.apiToken),
        phoneNumberId: effective.whatsapp.phoneNumberId,
        instanceName: effective.whatsapp.instanceName,
        source: whatsappSource
      },
      translation: {
        contactEmail: effective.translationContactEmail,
        source: translationSource
      }
    };
  }

  public saveConfig(input: ApiIntegrationsUpdateInput): ApiIntegrationsConfigDTO {
    if (input.freesoundApiKey !== undefined) {
      const cleanKey = input.freesoundApiKey.trim();
      if (cleanKey && !cleanKey.includes('****')) {
        this.stored.freesoundApiKey = this.wrapSecret(cleanKey);
      }
    }

    if (input.translationContactEmail !== undefined) {
      const cleanEmail = input.translationContactEmail.trim();
      if (cleanEmail) {
        this.stored.translationContactEmail = cleanEmail;
      } else {
        delete this.stored.translationContactEmail;
      }
    }

    if (input.whatsapp !== undefined) {
      const currentWa: StoredWhatsAppRecord = { ...(this.stored.whatsapp ?? {}) };
      if (input.whatsapp.provider !== undefined) {
        currentWa.provider = this.normalizeProvider(input.whatsapp.provider);
      }
      if (input.whatsapp.apiUrl !== undefined) {
        currentWa.apiUrl = input.whatsapp.apiUrl.trim();
      }
      if (input.whatsapp.apiToken !== undefined) {
        const cleanToken = input.whatsapp.apiToken.trim();
        if (cleanToken && !cleanToken.includes('****')) {
          currentWa.apiToken = this.wrapSecret(cleanToken);
        }
      }
      if (input.whatsapp.phoneNumberId !== undefined) {
        currentWa.phoneNumberId = input.whatsapp.phoneNumberId.trim();
      }
      if (input.whatsapp.instanceName !== undefined) {
        currentWa.instanceName = input.whatsapp.instanceName.trim();
      }
      this.stored.whatsapp = currentWa;
    }

    this.writeStoredFile(this.stored);
    return this.getMaskedConfig();
  }

  public resetConfig(scope: ApiResetScope = 'all'): ApiIntegrationsConfigDTO {
    if (scope === 'all' || scope === 'freesound') {
      delete this.stored.freesoundApiKey;
    }
    if (scope === 'all' || scope === 'whatsapp') {
      delete this.stored.whatsapp;
    }
    if (scope === 'all' || scope === 'translation') {
      delete this.stored.translationContactEmail;
    }

    this.writeStoredFile(this.stored);
    return this.getMaskedConfig();
  }

  public maskSecret(secret: string): string {
    const clean = (secret ?? '').trim();
    if (!clean) {
      return '';
    }
    if (clean.length <= 4) {
      return '****';
    }
    if (clean.length <= 10) {
      return `****${clean.slice(-4)}`;
    }
    return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
  }

  private wrapSecret(plainText: string): StoredSecret {
    if (this.cryptoAdapter?.isAvailable()) {
      return {
        encrypted: true,
        value: this.cryptoAdapter.encrypt(plainText)
      };
    }

    return {
      encrypted: false,
      value: Buffer.from(plainText, 'utf8').toString('base64')
    };
  }

  private unwrapSecret(secret?: StoredSecret): string {
    if (!secret || typeof secret.value !== 'string' || secret.value.length === 0) {
      return '';
    }

    try {
      if (secret.encrypted) {
        if (!this.cryptoAdapter?.isAvailable()) {
          return '';
        }
        return this.cryptoAdapter.decrypt(secret.value).trim();
      }
      return Buffer.from(secret.value, 'base64').toString('utf8').trim();
    } catch {
      return '';
    }
  }

  private readStoredFile(): StoredApiConfigFile {
    try {
      if (!fs.existsSync(this.storageFilePath)) {
        return { version: 1 };
      }
      const raw = fs.readFileSync(this.storageFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredApiConfigFile>;
      if (!parsed || typeof parsed !== 'object') {
        return { version: 1 };
      }
      return {
        version: 1,
        freesoundApiKey: parsed.freesoundApiKey,
        whatsapp: parsed.whatsapp,
        translationContactEmail: parsed.translationContactEmail
      };
    } catch {
      return { version: 1 };
    }
  }

  private writeStoredFile(data: StoredApiConfigFile): void {
    const dir = path.dirname(this.storageFilePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.storageFilePath, JSON.stringify(data, null, 2), {
      encoding: 'utf8',
      mode: 0o600
    });
  }

  private readEnvWhatsApp(): WhatsAppConfig {
    return {
      provider: this.normalizeProvider(process.env.WHATSAPP_PROVIDER),
      apiUrl: (process.env.WHATSAPP_API_URL ?? '').trim(),
      apiToken: (process.env.WHATSAPP_API_TOKEN ?? '').trim(),
      phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim(),
      instanceName: (process.env.WHATSAPP_INSTANCE ?? '').trim()
    };
  }

  private hasAnyWhatsAppField(record: StoredWhatsAppRecord): boolean {
    return Boolean(
      record.provider !== undefined ||
        (record.apiUrl ?? '').trim() ||
        record.apiToken?.value ||
        (record.phoneNumberId ?? '').trim() ||
        (record.instanceName ?? '').trim()
    );
  }

  private normalizeProvider(value?: string): WhatsAppProvider {
    const candidate = (value ?? '').trim().toLowerCase() as WhatsAppProvider;
    return VALID_WHATSAPP_PROVIDERS.includes(candidate) ? candidate : 'link_only';
  }
}
