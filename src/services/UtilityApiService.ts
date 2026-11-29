import { DndRulesHelper } from '../shared/DndRulesHelper';
import {
  AdventureAtmosphereDTO,
  CurrencyConversionDTO
} from '../shared/types';

interface GeocodingResultItem {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
}

interface GeocodingApiResponse {
  results?: GeocodingResultItem[];
}

interface ForecastApiResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  current_weather?: {
    temperature?: number;
    windspeed?: number;
    weathercode?: number;
    time?: string;
  };
}

interface CacheEntry {
  data: AdventureAtmosphereDTO;
  expiresAt: number;
}

export interface UtilityApiOptions {
  geocodingBaseUrl?: string;
  forecastBaseUrl?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
}

const DEFAULT_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const DEFAULT_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;

interface WeatherInterpretation {
  descriptionPt: string;
  baseHook: string;
}

const WMO_WEATHER_MAP: Readonly<Record<number, WeatherInterpretation>> = {
  0: {
    descriptionPt: 'Céu limpo',
    baseHook:
      'O horizonte se estende sem nuvens: visibilidade máxima para vigias e batedores, mas caravanas podem ser vistas a milhas de distância.'
  },
  1: {
    descriptionPt: 'Predominantemente limpo',
    baseHook:
      'Nuvens esparsas cruzam o céu azul enquanto viajantes aproveitam a estrada; ideal para emboscadas rápidas ao entardecer.'
  },
  2: {
    descriptionPt: 'Parcialmente nublado',
    baseHook:
      'Sombras de nuvens dançam sobre ruínas antigas, alternando luz e penumbra sobre o terreno da aventura.'
  },
  3: {
    descriptionPt: 'Nublado / encoberto',
    baseHook:
      'Um manto cinzento cobre os céus, abafando o som de passos e criando o clima perfeito para intrigas urbanas ou marchas tensas.'
  },
  45: {
    descriptionPt: 'Nevoeiro denso',
    baseHook:
      'Uma névoa espessa reduz a visibilidade a poucos metros (área levemente/fortemente obscurecida); algo se move entre as brumas.'
  },
  48: {
    descriptionPt: 'Nevoeiro com geada',
    baseHook:
      'Névoa gélida deposita cristais sobre armaduras e pedras, silenciando o ambiente e ocultando rastros recentes.'
  },
  51: {
    descriptionPt: 'Garoa leve',
    baseHook:
      'Uma garoa fina umedece capas e pergaminhos, tornando telhados e trilhas de pedra levemente escorregadios.'
  },
  53: {
    descriptionPt: 'Garoa moderada',
    baseHook:
      'A chuva miúda e persistente obriga fogueiras a serem protegidas e testa a paciência dos guardas nos portões.'
  },
  55: {
    descriptionPt: 'Garoa intensa',
    baseHook:
      'Chuva fina constante encharca o solo lamacento, dificultando rastreamento e reduzindo o alcance de tochas.'
  },
  56: {
    descriptionPt: 'Garoa congelante leve',
    baseHook:
      'Gotas congelantes formam uma película traiçoeira sobre pontes e escadarias antigas.'
  },
  57: {
    descriptionPt: 'Garoa congelante intensa',
    baseHook:
      'Gelo fino recobre cordas, escudos e selas; testes de Destreza (Acrobacia) podem ser exigidos em terreno inclinado.'
  },
  61: {
    descriptionPt: 'Chuva fraca',
    baseHook:
      'Chuva leve tamborila nos escudos e abafa ruídos distantes, favorecendo aproximações furtivas ao acampamento.'
  },
  63: {
    descriptionPt: 'Chuva moderada',
    baseHook:
      'Água escorre pelas estradas transformando trilhas em lamaçal; criaturas subterrâneas buscam abrigo na superfície.'
  },
  65: {
    descriptionPt: 'Chuva forte',
    baseHook:
      'Aguaceiro intenso castiga a região: rios transbordam, ataques à distância sofrem penalidades de visibilidade e abrigos valem ouro.'
  },
  66: {
    descriptionPt: 'Chuva congelante fraca',
    baseHook:
      'Chuva gélida castiga os viajantes sem proteção mágica ou capas pesadas, exigindo atenção redobrada ao descanso.'
  },
  67: {
    descriptionPt: 'Chuva congelante forte',
    baseHook:
      'Tempestade gélida congela poças instantaneamente; apenas tavernas fortificadas ou cavernas oferecem refúgio seguro.'
  },
  71: {
    descriptionPt: 'Neve fraca',
    baseHook:
      'Flocos suaves caem em silêncio absoluto, apagando pegadas antigas mas revelando qualquer rastro recente.'
  },
  73: {
    descriptionPt: 'Neve moderada',
    baseHook:
      'Um tapete branco desacelera carroças e patrulhas, enquanto fumaça de lareiras denuncia vilarejos distantes.'
  },
  75: {
    descriptionPt: 'Neve intensa / nevasca',
    baseHook:
      'Nevasca severa impõe terreno difícil e visibilidade mínima; predadores árticos usam a tormenta para caçar.'
  },
  77: {
    descriptionPt: 'Grãos de neve',
    baseHook:
      'Cristais secos fustigam o rosto dos aventureiros sob um céu pálido e silencioso.'
  },
  80: {
    descriptionPt: 'Pancadas de chuva leves',
    baseHook:
      'Nuvens carregadas despejam aguaceiros passageiros que obrigam o grupo a buscar abrigo em ruínas suspeitas.'
  },
  81: {
    descriptionPt: 'Pancadas de chuva moderadas',
    baseHook:
      'Rajadas de chuva intermitentes inundam valas e tornam pontes suspensas um desafio perigoso.'
  },
  82: {
    descriptionPt: 'Pancadas de chuva violentas',
    baseHook:
      'Tromba d’água repentina transforma desfiladeiros em torrentes furiosas; é preciso agir rápido para não perder suprimentos.'
  },
  85: {
    descriptionPt: 'Pancadas de neve leves',
    baseHook:
      'Rajadas súbitas de neve cortam os passos da montanha, escondendo fendas e armadilhas naturais.'
  },
  86: {
    descriptionPt: 'Pancadas de neve intensas',
    baseHook:
      'Tempestade branca bloqueia trilhas alpinas e desperta ecos estranhos vindos dos picos.'
  },
  95: {
    descriptionPt: 'Tempestade com trovoadas',
    baseHook:
      'Relâmpagos rasgam o céu e trovões estremecem a terra; magia elemental parece vibrar no ar e cavalos ficam inquietos.'
  },
  96: {
    descriptionPt: 'Tempestade com granizo leve',
    baseHook:
      'Trovoadas acompanhadas de granizo forçam combatentes a protegerem a cabeça e buscarem cobertura imediata.'
  },
  99: {
    descriptionPt: 'Tempestade severa com granizo forte',
    baseHook:
      'Tormenta cataclísmica de raios e granizo: estruturas frágeis cedem e um presságio arcano anuncia perigo iminente.'
  }
};

/**
 * Serviço POO complementar para utilidades de mesa de D&D:
 * ambientação climática imersiva via Open-Meteo e conversor oficial de moedas (PP/GP/EP/SP/CP).
 */
export class UtilityApiService {
  private readonly geocodingBaseUrl: string;
  private readonly forecastBaseUrl: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly atmosphereCache = new Map<string, CacheEntry>();

  constructor(options: UtilityApiOptions = {}) {
    this.geocodingBaseUrl = (
      options.geocodingBaseUrl ?? DEFAULT_GEOCODING_URL
    ).replace(/\/+$/, '');
    this.forecastBaseUrl = (
      options.forecastBaseUrl ?? DEFAULT_FORECAST_URL
    ).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  }

  /**
   * Consulta o clima real de uma cidade/região via Open-Meteo e gera ambientação e gancho narrativo de D&D.
   */
  public async getAdventureAtmosphere(
    cityName: string
  ): Promise<AdventureAtmosphereDTO> {
    const cleanCity = cityName.trim();
    if (!cleanCity) {
      throw new Error('Informe o nome de uma cidade ou região para consultar o clima.');
    }

    const cacheKey = cleanCity.toLowerCase();
    const cached = this.getCachedAtmosphere(cacheKey);
    if (cached) {
      return cached;
    }

    const location = await this.geocodeCity(cleanCity);
    const forecast = await this.fetchForecast(location.latitude, location.longitude);

    const temperatureC = Number(
      forecast.current?.temperature_2m ?? forecast.current_weather?.temperature ?? 20
    );
    const windSpeedKmh = Number(
      forecast.current?.wind_speed_10m ?? forecast.current_weather?.windspeed ?? 0
    );
    const weatherCode = Number(
      forecast.current?.weather_code ?? forecast.current_weather?.weathercode ?? 0
    );

    const interpretation = this.interpretWeather(weatherCode);
    const rpgHook = this.buildRpgHook(
      interpretation.baseHook,
      temperatureC,
      windSpeedKmh,
      weatherCode
    );

    const locationLabel = [location.name, location.admin1, location.country]
      .filter((part): part is string => Boolean(part && part.trim()))
      .join(', ');

    const dto: AdventureAtmosphereDTO = {
      locationName: locationLabel || cleanCity,
      temperatureC: Number(temperatureC.toFixed(1)),
      windSpeedKmh: Number(windSpeedKmh.toFixed(1)),
      weatherCode,
      weatherDescriptionPt: interpretation.descriptionPt,
      rpgHook,
      fetchedAt: new Date().toISOString()
    };

    this.setCachedAtmosphere(cacheKey, dto);
    return dto;
  }

  /**
   * Converte moedas de D&D 5e (Platina, Ouro, Electro, Prata e Cobre) usando DndRulesHelper.
   */
  public convertCurrency(
    pp: number,
    gp: number,
    ep: number,
    sp: number,
    cp: number
  ): CurrencyConversionDTO {
    return DndRulesHelper.convertCoins(pp, gp, ep, sp, cp);
  }

  /**
   * Limpa o cache em memória de consultas climáticas.
   */
  public clearCache(): void {
    this.atmosphereCache.clear();
  }

  private async geocodeCity(cityName: string): Promise<GeocodingResultItem> {
    const params = new URLSearchParams({
      name: cityName,
      count: '1',
      language: 'pt',
      format: 'json'
    });

    const data = await this.fetchJson<GeocodingApiResponse>(
      `${this.geocodingBaseUrl}?${params.toString()}`,
      'geocodificação Open-Meteo'
    );

    const first = data.results?.[0];
    if (!first) {
      throw new Error(
        `Cidade "${cityName}" não encontrada na API Open-Meteo. Tente um nome próximo ou em inglês.`
      );
    }

    return first;
  }

  private async fetchForecast(
    latitude: number,
    longitude: number
  ): Promise<ForecastApiResponse> {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: 'temperature_2m,wind_speed_10m,weather_code',
      timezone: 'auto'
    });

    return this.fetchJson<ForecastApiResponse>(
      `${this.forecastBaseUrl}?${params.toString()}`,
      'previsão Open-Meteo'
    );
  }

  private async fetchJson<T>(url: string, contextLabel: string): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(
          `Serviço de ${contextLabel} retornou HTTP ${response.status}.`
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(
          `Tempo limite (${this.timeoutMs / 1000}s) excedido ao consultar ${contextLabel}.`
        );
      }
      if (error instanceof Error) {
        throw new Error(`Falha ao consultar ${contextLabel}: ${error.message}`);
      }
      throw new Error(`Falha desconhecida ao consultar ${contextLabel}.`);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private interpretWeather(weatherCode: number): WeatherInterpretation {
    return (
      WMO_WEATHER_MAP[weatherCode] ?? {
        descriptionPt: `Condição atmosférica variável (código WMO ${weatherCode})`,
        baseHook:
          'O clima instável altera o humor dos aldeões e torna imprevisível a travessia pelos ermos.'
      }
    );
  }

  private buildRpgHook(
    baseHook: string,
    temperatureC: number,
    windSpeedKmh: number,
    weatherCode: number
  ): string {
    const modifiers: string[] = [];

    if (temperatureC <= 5) {
      modifiers.push(
        'Frio intenso: personagens sem agasalhos adequados podem realizar salvaguardas de Constituição contra exaustão.'
      );
    } else if (temperatureC >= 32) {
      modifiers.push(
        'Calor escaldante: o consumo de água dobra durante marchas e armaduras pesadas exigem atenção à fadiga.'
      );
    }

    if (windSpeedKmh >= 35) {
      modifiers.push(
        'Ventos fortes: ataques à distância em campo aberto e manobras de voo sofrem desvantagem ou exigem testes extras.'
      );
    } else if (windSpeedKmh >= 20 && weatherCode < 95) {
      modifiers.push(
        'Brisa cortante: fumaça e cheiros denunciam acampamentos a favor do vento.'
      );
    }

    return [baseHook, ...modifiers].join(' ');
  }

  private getCachedAtmosphere(key: string): AdventureAtmosphereDTO | null {
    const entry = this.atmosphereCache.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.atmosphereCache.delete(key);
      return null;
    }
    return entry.data;
  }

  private setCachedAtmosphere(key: string, data: AdventureAtmosphereDTO): void {
    this.atmosphereCache.set(key, {
      data,
      expiresAt: Date.now() + this.cacheTtlMs
    });
  }
}
