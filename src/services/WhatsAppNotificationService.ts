import {
  WhatsAppConfig,
  WhatsAppProvider,
  WhatsAppSendResult
} from '../shared/types';

export interface WhatsAppRecipient {
  id?: number;
  playerId?: number;
  name?: string;
  playerName?: string;
  whatsappPhone: string;
}

export interface WhatsAppNotificationOptions {
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_CLOUD_API_URL = 'https://graph.facebook.com/v20.0';
const DEFAULT_CALLMEBOT_URL = 'https://api.callmebot.com/whatsapp.php';
const VALID_PROVIDERS: readonly WhatsAppProvider[] = [
  'cloud_api',
  'evolution',
  'callmebot',
  'link_only'
];

/**
 * Serviço POO para envio de lembretes automáticos via WhatsApp aos jogadores da campanha.
 * Suporta Meta Cloud API, Evolution API, CallMeBot e geração segura de links wa.me.
 */
export class WhatsAppNotificationService {
  private readonly timeoutMs: number;
  private sessionConfig: WhatsAppConfig | null = null;
  private persistentConfig: WhatsAppConfig | null = null;

  constructor(options: WhatsAppNotificationOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  /**
   * Define configuração persistida carregada do cofre local (`userData`),
   * mantendo compatibilidade com overrides em memória da sessão.
   */
  public setPersistentConfig(config: Partial<WhatsAppConfig> | null): void {
    this.sessionConfig = null;
    if (!config) {
      this.persistentConfig = null;
      return;
    }

    const base = this.readEnvConfig();
    this.persistentConfig = {
      provider: this.normalizeProvider(config.provider ?? base.provider),
      apiUrl: (config.apiUrl ?? base.apiUrl).trim(),
      apiToken: (config.apiToken ?? base.apiToken).trim(),
      phoneNumberId: (config.phoneNumberId ?? base.phoneNumberId).trim(),
      instanceName: (config.instanceName ?? base.instanceName).trim()
    };
  }

  /**
   * Armazena configuração customizada de WhatsApp apenas em memória de sessão (sem persistir tokens).
   */
  public setSessionConfig(config: Partial<WhatsAppConfig> | null): void {
    if (!config) {
      this.sessionConfig = null;
      return;
    }

    const base = this.persistentConfig ?? this.readEnvConfig();
    this.sessionConfig = {
      provider: this.normalizeProvider(config.provider ?? base.provider),
      apiUrl: (config.apiUrl ?? base.apiUrl).trim(),
      apiToken: (config.apiToken ?? base.apiToken).trim(),
      phoneNumberId: (config.phoneNumberId ?? base.phoneNumberId).trim(),
      instanceName: (config.instanceName ?? base.instanceName).trim()
    };
  }

  /**
   * Retorna a configuração efetiva com o token mascarado para exibição segura na interface/logs.
   */
  public getMaskedConfig(): WhatsAppConfig {
    const effective = this.resolveConfig();
    return {
      ...effective,
      apiToken: this.maskSecret(effective.apiToken)
    };
  }

  /**
   * Normaliza telefone brasileiro/internacional para dígitos E.164 (sem o '+').
   * Remove símbolos, remove prefixo 00/0 inicial e adiciona DDI 55 quando possuir 10 ou 11 dígitos.
   */
  public normalizePhone(rawPhone: string): string {
    let digits = (rawPhone ?? '').replace(/\D/g, '');
    if (!digits) {
      return '';
    }

    if (digits.startsWith('00')) {
      digits = digits.slice(2);
    }

    if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) {
      digits = digits.slice(1);
    }

    if (digits.length === 10 || digits.length === 11) {
      digits = `55${digits}`;
    }

    if (!/^\d{10,15}$/.test(digits)) {
      return '';
    }

    return digits;
  }

  /**
   * Retorna o telefone normalizado no formato E.164 completo com '+'.
   */
  public formatE164(rawPhone: string): string {
    const digits = this.normalizePhone(rawPhone);
    return digits ? `+${digits}` : '';
  }

  /**
   * Gera a URL oficial clicável wa.me para abertura direta no WhatsApp Web/Desktop/Mobile.
   */
  public buildWaMeUrl(normalizedDigits: string, message: string): string {
    if (!normalizedDigits) {
      return '';
    }
    return `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(message)}`;
  }

  /**
   * Monta a mensagem padronizada de lembrete de sessão de D&D em português.
   */
  public buildSessionReminderMessage(
    campaignName: string,
    sessionDateIso: string,
    summary?: string
  ): string {
    const safeCampaign = campaignName.trim() || 'Campanha de D&D';
    const formattedDate = this.formatSessionDate(sessionDateIso);

    const lines: string[] = [
      `⚔️ *Lembrete de Sessão — ${safeCampaign}*`,
      `📅 *Próxima sessão:* ${formattedDate}`
    ];

    const cleanSummary = summary?.trim();
    if (cleanSummary) {
      lines.push(`📜 *Resumo / Gancho:* ${cleanSummary}`);
    }

    lines.push('🎲 Prepare sua ficha, magias e dados. Nos vemos na mesa!');
    return lines.join('\n');
  }

  /**
   * Envia (ou gera links wa.me para) os lembretes aos jogadores informados,
   * tratando falhas individualmente por destinatário sem expor credenciais.
   */
  public async sendReminders(
    players: WhatsAppRecipient[],
    message: string,
    configOverride?: Partial<WhatsAppConfig>
  ): Promise<WhatsAppSendResult[]> {
    const cleanMessage = message.trim();
    if (!cleanMessage) {
      throw new Error('A mensagem de lembrete do WhatsApp não pode ser vazia.');
    }

    const effectiveConfig = this.resolveConfig(configOverride);
    const results: WhatsAppSendResult[] = [];

    for (const player of players) {
      const playerId = player.playerId ?? player.id ?? 0;
      const playerName = (player.playerName ?? player.name ?? 'Jogador').trim();
      const normalizedDigits = this.normalizePhone(player.whatsappPhone);

      if (!normalizedDigits) {
        results.push({
          playerId,
          playerName,
          phone: player.whatsappPhone,
          status: 'FAILED',
          provider: effectiveConfig.provider,
          detail:
            'Telefone inválido para padrão E.164 (informe DDD + número ou DDI completo).',
          waMeUrl: ''
        });
        continue;
      }

      const waMeUrl = this.buildWaMeUrl(normalizedDigits, cleanMessage);

      if (effectiveConfig.provider === 'link_only') {
        results.push({
          playerId,
          playerName,
          phone: `+${normalizedDigits}`,
          status: 'LINK_GENERATED',
          provider: 'link_only',
          detail: 'Link oficial wa.me gerado para disparo manual pelo Mestre.',
          waMeUrl
        });
        continue;
      }

      const outcome = await this.dispatchToProvider(
        effectiveConfig,
        normalizedDigits,
        cleanMessage,
        waMeUrl
      );

      results.push({
        playerId,
        playerName,
        phone: `+${normalizedDigits}`,
        status: outcome.status,
        provider: effectiveConfig.provider,
        detail: outcome.detail,
        waMeUrl
      });
    }

    return results;
  }

  private async dispatchToProvider(
    config: WhatsAppConfig,
    normalizedDigits: string,
    message: string,
    waMeUrl: string
  ): Promise<{ status: WhatsAppSendResult['status']; detail: string }> {
    try {
      switch (config.provider) {
        case 'cloud_api':
          return await this.sendViaCloudApi(config, normalizedDigits, message);
        case 'evolution':
          return await this.sendViaEvolutionApi(config, normalizedDigits, message);
        case 'callmebot':
          return await this.sendViaCallMeBot(config, normalizedDigits, message);
        case 'link_only':
        default:
          return {
            status: 'LINK_GENERATED',
            detail: waMeUrl ? 'Link wa.me gerado.' : 'Link indisponível.'
          };
      }
    } catch (error) {
      const safeMessage =
        error instanceof Error && error.name === 'AbortError'
          ? `Tempo limite (${this.timeoutMs / 1000}s) excedido ao contatar ${config.provider}.`
          : error instanceof Error
            ? this.sanitizeSecretFromText(error.message, config.apiToken)
            : 'Erro desconhecido ao enviar mensagem.';

      return {
        status: 'FAILED',
        detail: `${safeMessage} Use o link wa.me como fallback.`
      };
    }
  }

  private async sendViaCloudApi(
    config: WhatsAppConfig,
    normalizedDigits: string,
    message: string
  ): Promise<{ status: WhatsAppSendResult['status']; detail: string }> {
    if (!config.apiToken || !config.phoneNumberId) {
      return {
        status: 'FAILED',
        detail:
          'Credenciais da Meta Cloud API incompletas (WHATSAPP_API_TOKEN e WHATSAPP_PHONE_NUMBER_ID). Link wa.me disponível como fallback.'
      };
    }

    const base = (config.apiUrl || DEFAULT_CLOUD_API_URL).replace(/\/+$/, '');
    const endpoint = base.endsWith('/messages')
      ? base
      : `${base}/${encodeURIComponent(config.phoneNumberId)}/messages`;

    const response = await this.fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizedDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: message
        }
      })
    });

    if (!response.ok) {
      const errorText = this.sanitizeSecretFromText(
        await this.safeReadText(response),
        config.apiToken
      );
      return {
        status: 'FAILED',
        detail: `Meta Cloud API retornou HTTP ${response.status}${errorText ? `: ${errorText.slice(0, 180)}` : ''}.`
      };
    }

    return {
      status: 'SENT',
      detail: 'Mensagem enviada com sucesso via Meta WhatsApp Cloud API.'
    };
  }

  private async sendViaEvolutionApi(
    config: WhatsAppConfig,
    normalizedDigits: string,
    message: string
  ): Promise<{ status: WhatsAppSendResult['status']; detail: string }> {
    if (!config.apiUrl || !config.apiToken || !config.instanceName) {
      return {
        status: 'FAILED',
        detail:
          'Configuração da Evolution API incompleta (URL, Token e Nome da Instância são obrigatórios). Link wa.me disponível como fallback.'
      };
    }

    const base = config.apiUrl.replace(/\/+$/, '');
    const endpoint = `${base}/message/sendText/${encodeURIComponent(config.instanceName)}`;

    const response = await this.fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        apikey: config.apiToken,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        number: normalizedDigits,
        text: message
      })
    });

    if (!response.ok) {
      const errorText = this.sanitizeSecretFromText(
        await this.safeReadText(response),
        config.apiToken
      );
      return {
        status: 'FAILED',
        detail: `Evolution API retornou HTTP ${response.status}${errorText ? `: ${errorText.slice(0, 180)}` : ''}.`
      };
    }

    return {
      status: 'SENT',
      detail: `Mensagem enviada com sucesso via Evolution API (instância ${config.instanceName}).`
    };
  }

  private async sendViaCallMeBot(
    config: WhatsAppConfig,
    normalizedDigits: string,
    message: string
  ): Promise<{ status: WhatsAppSendResult['status']; detail: string }> {
    if (!config.apiToken) {
      return {
        status: 'FAILED',
        detail:
          'API Key do CallMeBot não informada (WHATSAPP_API_TOKEN). Link wa.me disponível como fallback.'
      };
    }

    const base = (config.apiUrl || DEFAULT_CALLMEBOT_URL).replace(/\/+$/, '');
    const params = new URLSearchParams({
      phone: `+${normalizedDigits}`,
      text: message,
      apikey: config.apiToken
    });
    const endpoint = `${base}?${params.toString()}`;

    const response = await this.fetchWithTimeout(endpoint, {
      method: 'GET'
    });

    if (!response.ok) {
      return {
        status: 'FAILED',
        detail: `CallMeBot retornou HTTP ${response.status}. Verifique telefone autorizado e API Key.`
      };
    }

    return {
      status: 'SENT',
      detail: 'Mensagem enviada com sucesso via CallMeBot API.'
    };
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      return await fetch(url, {
        ...init,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async safeReadText(response: Response): Promise<string> {
    try {
      return await response.text();
    } catch {
      return '';
    }
  }

  private resolveConfig(override?: Partial<WhatsAppConfig>): WhatsAppConfig {
    const envConfig = this.readEnvConfig();
    const base = this.sessionConfig ?? this.persistentConfig ?? envConfig;

    return {
      provider: this.normalizeProvider(override?.provider ?? base.provider),
      apiUrl: (override?.apiUrl ?? base.apiUrl).trim(),
      apiToken: (override?.apiToken ?? base.apiToken).trim(),
      phoneNumberId: (override?.phoneNumberId ?? base.phoneNumberId).trim(),
      instanceName: (override?.instanceName ?? base.instanceName).trim()
    };
  }

  private readEnvConfig(): WhatsAppConfig {
    return {
      provider: this.normalizeProvider(process.env.WHATSAPP_PROVIDER),
      apiUrl: (process.env.WHATSAPP_API_URL ?? '').trim(),
      apiToken: (process.env.WHATSAPP_API_TOKEN ?? '').trim(),
      phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim(),
      instanceName: (process.env.WHATSAPP_INSTANCE ?? '').trim()
    };
  }

  private normalizeProvider(value?: string): WhatsAppProvider {
    const candidate = (value ?? '').trim().toLowerCase() as WhatsAppProvider;
    return VALID_PROVIDERS.includes(candidate) ? candidate : 'link_only';
  }

  private maskSecret(secret: string): string {
    if (!secret) {
      return '';
    }
    if (secret.length <= 4) {
      return '****';
    }
    return `${'*'.repeat(Math.min(8, secret.length - 4))}${secret.slice(-4)}`;
  }

  private sanitizeSecretFromText(text: string, secret: string): string {
    if (!secret || !text) {
      return text;
    }
    return text.split(secret).join('***');
  }

  private formatSessionDate(sessionDateIso: string): string {
    const raw = (sessionDateIso ?? '').trim();
    if (!raw) {
      return 'A definir';
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return raw;
    }
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(parsed);
  }
}
