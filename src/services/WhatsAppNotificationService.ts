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
  callmebotApiKey?: string | null;
}

export interface WhatsAppNotificationOptions {
  timeoutMs?: number;
  batchDelayMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_BATCH_DELAY_MS = 1_200;
const DEFAULT_CALLMEBOT_URL = 'https://api.callmebot.com/whatsapp.php';
const VALID_PROVIDERS: readonly WhatsAppProvider[] = ['callmebot', 'link_only'];

/**
 * Serviço POO para envio de lembretes automáticos via WhatsApp aos jogadores da campanha.
 * Opera exclusivamente com CallMeBot API (por jogador) e fallback de link oficial wa.me.
 */
export class WhatsAppNotificationService {
  private readonly timeoutMs: number;
  private readonly batchDelayMs: number;
  private readonly fetchFn: typeof fetch;
  private sessionConfig: WhatsAppConfig | null = null;
  private persistentConfig: WhatsAppConfig | null = null;

  constructor(options: WhatsAppNotificationOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.batchDelayMs = options.batchDelayMs ?? DEFAULT_BATCH_DELAY_MS;
    this.fetchFn = options.fetchFn ?? fetch;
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
      apiUrl: (config.apiUrl ?? base.apiUrl).trim()
    };
  }

  /**
   * Armazena configuração customizada de WhatsApp apenas em memória de sessão.
   */
  public setSessionConfig(config: Partial<WhatsAppConfig> | null): void {
    if (!config) {
      this.sessionConfig = null;
      return;
    }

    const base = this.persistentConfig ?? this.readEnvConfig();
    this.sessionConfig = {
      provider: this.normalizeProvider(config.provider ?? base.provider),
      apiUrl: (config.apiUrl ?? base.apiUrl).trim()
    };
  }

  /**
   * Retorna a configuração efetiva para exibição segura na interface/logs.
   */
  public getMaskedConfig(): WhatsAppConfig {
    return { ...this.resolveConfig() };
  }

  /**
   * Normaliza telefone brasileiro/internacional para apenas dígitos E.164 (sem o '+').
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
   * Monta a URL oficial da CallMeBot API com URLSearchParams e telefone apenas em dígitos.
   */
  public buildCallMeBotUrl(
    normalizedDigits: string,
    message: string,
    apiKey: string,
    customApiUrl?: string
  ): string {
    const baseUrl = (customApiUrl || DEFAULT_CALLMEBOT_URL).trim();
    const url = new URL(baseUrl);
    url.searchParams.set('phone', normalizedDigits);
    url.searchParams.set('text', message);
    url.searchParams.set('apikey', apiKey.trim());
    return url.toString();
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
   * Envia via CallMeBot (por jogador) ou gera fallback wa.me individualmente,
   * respeitando cadência entre disparos em lote e sem nunca expor a apikey em erros/logs.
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
    let callMeBotDispatchesCount = 0;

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
          providerUsed: 'WA_ME_FALLBACK',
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
          providerUsed: 'WA_ME_FALLBACK',
          detail: 'Link oficial wa.me gerado para disparo manual pelo Mestre.',
          waMeUrl,
          fallbackUrl: waMeUrl
        });
        continue;
      }

      const playerApiKey = (player.callmebotApiKey ?? '').trim();
      if (!playerApiKey) {
        results.push({
          playerId,
          playerName,
          phone: `+${normalizedDigits}`,
          status: 'FALLBACK',
          provider: 'callmebot',
          providerUsed: 'WA_ME_FALLBACK',
          detail:
            'Jogador sem CallMeBot API Key cadastrada. Link manual wa.me gerado como fallback.',
          waMeUrl,
          fallbackUrl: waMeUrl
        });
        continue;
      }

      if (callMeBotDispatchesCount > 0 && this.batchDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.batchDelayMs));
      }
      callMeBotDispatchesCount += 1;

      const outcome = await this.sendViaCallMeBot(
        effectiveConfig,
        normalizedDigits,
        cleanMessage,
        playerApiKey
      );

      results.push({
        playerId,
        playerName,
        phone: `+${normalizedDigits}`,
        status: outcome.status,
        provider: 'callmebot',
        providerUsed: 'CALLMEBOT',
        detail: outcome.detail,
        waMeUrl,
        fallbackUrl: waMeUrl
      });
    }

    return results;
  }

  private async sendViaCallMeBot(
    config: WhatsAppConfig,
    normalizedDigits: string,
    message: string,
    apiKey: string
  ): Promise<{ status: WhatsAppSendResult['status']; detail: string }> {
    try {
      const endpoint = this.buildCallMeBotUrl(
        normalizedDigits,
        message,
        apiKey,
        config.apiUrl || DEFAULT_CALLMEBOT_URL
      );

      const response = await this.fetchFn(endpoint, {
        method: 'GET',
        signal: AbortSignal.timeout(this.timeoutMs)
      });

      const bodyText = await this.safeReadText(response);
      const lowerBody = bodyText.toLowerCase();

      if (
        lowerBody.includes('apikey is invalid') ||
        lowerBody.includes('phone number not found')
      ) {
        return {
          status: 'FAILED',
          detail:
            'API Key do CallMeBot inválida ou número não ativado. Use o link wa.me como fallback.'
        };
      }

      const isQueued = lowerBody.includes('message queued');
      const hasErrorMarker = lowerBody.includes('error');
      if (response.ok && (isQueued || !hasErrorMarker)) {
        return {
          status: 'SENT',
          detail: 'Mensagem enviada automaticamente via CallMeBot API.'
        };
      }

      const sanitizedBody = this.sanitizeSecretFromText(bodyText, apiKey).replace(/\s+/g, ' ').trim();
      return {
        status: 'FAILED',
        detail: `CallMeBot retornou HTTP ${response.status}${
          sanitizedBody ? `: ${sanitizedBody.slice(0, 140)}` : ''
        }. Use o link wa.me como fallback.`
      };
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === 'AbortError' || error.name === 'TimeoutError');

      const safeMessage = isTimeout
        ? `Tempo limite (${this.timeoutMs / 1000}s) excedido ao contatar CallMeBot.`
        : error instanceof Error
          ? this.sanitizeSecretFromText(error.message, apiKey)
          : 'Erro desconhecido ao enviar mensagem via CallMeBot.';

      return {
        status: 'FAILED',
        detail: `${safeMessage} Use o link wa.me como fallback.`
      };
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
      apiUrl: (override?.apiUrl ?? base.apiUrl).trim()
    };
  }

  private readEnvConfig(): WhatsAppConfig {
    return {
      provider: this.normalizeProvider(process.env.WHATSAPP_PROVIDER),
      apiUrl: (process.env.WHATSAPP_API_URL ?? '').trim()
    };
  }

  private normalizeProvider(value?: string): WhatsAppProvider {
    const candidate = (value ?? '').trim().toLowerCase() as WhatsAppProvider;
    return VALID_PROVIDERS.includes(candidate) ? candidate : 'callmebot';
  }

  private sanitizeSecretFromText(text: string, secret: string): string {
    if (!secret || !text) {
      return text;
    }
    const cleanSecret = secret.trim();
    if (!cleanSecret) {
      return text;
    }
    return text
      .split(cleanSecret)
      .join('***')
      .split(encodeURIComponent(cleanSecret))
      .join('***');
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
