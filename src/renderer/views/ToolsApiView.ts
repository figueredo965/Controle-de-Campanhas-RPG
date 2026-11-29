import type {
  AdventureAtmosphereDTO,
  CurrencyConversionDTO,
  DndApiSearchResult,
  DndSearchCategory,
  TranslationResult,
  UserDTO,
  WhatsAppConfig,
  WhatsAppProvider
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

/**
 * Painel integrado das 4 APIs Obrigatórias (RF08, RF09, RF10 e RF11).
 */
export class ToolsApiView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-tools');
  private readonly api: ApiClient;

  private dndResults: DndApiSearchResult[] = [];
  private lastTranslation: TranslationResult | null = null;
  private lastAtmosphere: AdventureAtmosphereDTO | null = null;
  private lastCoins: CurrencyConversionDTO | null = null;
  private whatsappConfig: WhatsAppConfig | null = null;
  private lastUser: UserDTO | null = null;

  constructor(api: ApiClient) {
    this.api = api;
  }

  public async render(currentUser: UserDTO): Promise<void> {
    this.lastUser = currentUser;
    if (currentUser.role === 'DM' && !this.whatsappConfig) {
      try {
        this.whatsappConfig = await this.api.getWhatsAppConfig();
      } catch {
        this.whatsappConfig = null;
      }
    }

    DomHelper.clear(this.container);

    const header = DomHelper.createElement('div', {
      className: 'mb-4',
      children: [
        DomHelper.createElement('h2', {
          className: 'h4 fw-bold text-gold mb-1',
          text: 'APIs & Utilidades da Mesa'
        }),
        DomHelper.createElement('p', {
          className: 'text-secondary small mb-0',
          text: 'Regras oficiais D&D 5e, Tradução EN→PT-BR, Ambientação Climática + Moedas e Configuração WhatsApp.'
        })
      ]
    });

    const grid = DomHelper.createElement('div', { className: 'row g-4' });
    const col1 = DomHelper.createElement('div', { className: 'col-12 col-xl-6 vstack gap-4' });
    const col2 = DomHelper.createElement('div', { className: 'col-12 col-xl-6 vstack gap-4' });

    col1.appendChild(this.buildDndRulesCard());
    col1.appendChild(this.buildTranslationCard());

    col2.appendChild(this.buildUtilityCard());
    if (currentUser.role === 'DM') {
      col2.appendChild(this.buildWhatsAppConfigCard());
    }

    grid.append(col1, col2);
    this.container.append(header, grid);
  }

  private buildDndRulesCard(): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-book-half', 'me-2 text-warning'), 'RF08 — Regras D&D 5e (dnd5eapi.co)']
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2 mb-3' });
    const catSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['monsters', 'Monstros'],
      ['spells', 'Magias'],
      ['equipment', 'Equipamentos']
    ] as const) {
      catSelect.appendChild(DomHelper.createElement('option', { text: label, attrs: { value: val } }));
    }

    const queryIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', placeholder: 'Ex.: fireball, goblin, longsword...' }
    });

    const searchBtn = DomHelper.createElement('button', {
      className: 'btn btn-warning btn-sm fw-semibold w-100',
      attrs: { type: 'submit' },
      text: 'Consultar'
    });

    const catCol = DomHelper.createElement('div', { className: 'col-4' });
    catCol.appendChild(catSelect);
    const qCol = DomHelper.createElement('div', { className: 'col-5' });
    qCol.appendChild(queryIn);
    const btnCol = DomHelper.createElement('div', { className: 'col-3' });
    btnCol.appendChild(searchBtn);
    form.append(catCol, qCol, btnCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          searchBtn.disabled = true;
          this.dndResults = await this.api.searchDnd(
            catSelect.value as DndSearchCategory,
            queryIn.value
          );
          if (this.lastUser) {
            await this.render(this.lastUser);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro na consulta D&D.', 'danger');
        } finally {
          searchBtn.disabled = false;
        }
      })();
    });

    body.appendChild(form);

    if (this.dndResults.length > 0) {
      const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
      for (const item of this.dndResults.slice(0, 8)) {
        const descField = Array.isArray(item.rawDetails.desc)
          ? (item.rawDetails.desc as unknown[]).map(String).join('\n')
          : '';

        const box = DomHelper.createElement('div', {
          className: 'p-2 rpg-subcard small',
          children: [
            DomHelper.createElement('div', { className: 'fw-bold text-gold', text: item.name }),
            DomHelper.createElement('div', { className: 'text-secondary mb-1', text: item.summary }),
            descField
              ? DomHelper.createElement('div', {
                  className: 'text-light rpg-pre mb-2',
                  text: descField.slice(0, 500)
                })
              : null
          ]
        });

        const textToTranslate = descField || `${item.name}: ${item.summary}`;
        const trBtn = DomHelper.createElement('button', {
          className: 'btn btn-outline-info btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-translate', 'me-1'), 'Traduzir p/ PT-BR']
        });
        trBtn.addEventListener('click', () => {
          void this.runQuickTranslation(textToTranslate);
        });
        box.appendChild(trBtn);
        list.appendChild(box);
      }
      body.appendChild(list);
    }

    card.appendChild(body);
    return card;
  }

  private buildTranslationCard(): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-translate', 'me-2 text-info'), 'RF09 — Tradutor EN → PT-BR (MyMemory)']
      })
    );

    const inputArea = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm mb-2',
      attrs: {
        rows: '3',
        maxlength: '5000',
        placeholder: 'Cole descrições de magias, monstros ou itens em inglês...'
      }
    });
    inputArea.value = this.lastTranslation?.originalText ?? '';

    const btn = DomHelper.createElement('button', {
      className: 'btn btn-info btn-sm fw-semibold mb-3',
      attrs: { type: 'button' },
      text: 'Traduzir Agora'
    });
    btn.addEventListener('click', () => void this.runQuickTranslation(inputArea.value));

    body.append(inputArea, btn);

    if (this.lastTranslation) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'p-3 rpg-subcard small',
          children: [
            DomHelper.createElement('div', {
              className: 'text-secondary mb-1',
              text: `Provedor: ${this.lastTranslation.provider}`
            }),
            DomHelper.createElement('div', {
              className: 'text-light rpg-pre',
              text: this.lastTranslation.translatedText
            })
          ]
        })
      );
    }

    card.appendChild(body);
    return card;
  }

  private buildUtilityCard(): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body vstack gap-3' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-0',
        children: [
          DomHelper.icon('bi-cloud-sun', 'me-2 text-warning'),
          'RF11 — Clima/Ambientação RPG & Conversor de Moedas'
        ]
      })
    );

    // Clima Open-Meteo
    const weatherRow = DomHelper.createElement('div', { className: 'input-group input-group-sm' });
    const cityIn = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: { type: 'text', placeholder: 'Cidade real para inspirar o clima (ex.: Curitiba, Londres)...' }
    });
    const weatherBtn = DomHelper.createElement('button', {
      className: 'btn btn-outline-warning',
      attrs: { type: 'button' },
      text: 'Gerar Clima'
    });
    weatherRow.append(cityIn, weatherBtn);

    weatherBtn.addEventListener('click', () => {
      void (async () => {
        try {
          weatherBtn.disabled = true;
          this.lastAtmosphere = await this.api.getAtmosphere(cityIn.value);
          if (this.lastUser) {
            await this.render(this.lastUser);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao buscar clima.', 'danger');
        } finally {
          weatherBtn.disabled = false;
        }
      })();
    });

    body.appendChild(weatherRow);

    if (this.lastAtmosphere) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'p-2 rpg-subcard small',
          children: [
            DomHelper.createElement('div', {
              className: 'fw-bold text-gold',
              text: `${this.lastAtmosphere.locationName} — ${this.lastAtmosphere.temperatureC}°C | Vento ${this.lastAtmosphere.windSpeedKmh} km/h (${this.lastAtmosphere.weatherDescriptionPt})`
            }),
            DomHelper.createElement('div', {
              className: 'text-light mt-1',
              text: this.lastAtmosphere.rpgHook
            })
          ]
        })
      );
    }

    // Conversor de Moedas D&D 5e
    const coinForm = DomHelper.createElement('form', { className: 'row g-2' });
    const ppIn = this.coinInput(this.lastCoins?.pp ?? 0);
    const gpIn = this.coinInput(this.lastCoins?.gp ?? 10);
    const epIn = this.coinInput(this.lastCoins?.ep ?? 0);
    const spIn = this.coinInput(this.lastCoins?.sp ?? 0);
    const cpIn = this.coinInput(this.lastCoins?.cp ?? 0);

    for (const [lbl, el] of [
      ['PP', ppIn],
      ['GP', gpIn],
      ['EP', epIn],
      ['SP', spIn],
      ['CP', cpIn]
    ] as const) {
      const col = DomHelper.createElement('div', { className: 'col' });
      col.append(
        DomHelper.createElement('label', { className: 'form-label small mb-1', text: lbl }),
        el
      );
      coinForm.appendChild(col);
    }

    const coinBtnCol = DomHelper.createElement('div', { className: 'col-12' });
    coinBtnCol.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-outline-light btn-sm w-100',
        attrs: { type: 'submit' },
        children: [DomHelper.icon('bi-coin', 'me-1'), 'Converter Moedas']
      })
    );
    coinForm.appendChild(coinBtnCol);

    coinForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          this.lastCoins = await this.api.convertCoins(
            Number(ppIn.value),
            Number(gpIn.value),
            Number(epIn.value),
            Number(spIn.value),
            Number(cpIn.value)
          );
          if (this.lastUser) {
            await this.render(this.lastUser);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao converter moedas.', 'danger');
        }
      })();
    });

    body.appendChild(coinForm);

    if (this.lastCoins) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'p-2 rpg-subcard small fw-semibold text-gold',
          text: `Total: ${this.lastCoins.totalGold.toFixed(2)} PO (GP) = ${this.lastCoins.totalCopper.toLocaleString(
            'pt-BR'
          )} PC (CP)`
        })
      );
    }

    card.appendChild(body);
    return card;
  }

  private buildWhatsAppConfigCard(): HTMLElement {
    const cfg = this.whatsappConfig;
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-whatsapp', 'me-2 text-success'), 'RF10 — Provedor WhatsApp (Sessão)']
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2' });
    const provSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['link_only', 'Apenas links oficiais wa.me (sem token)'],
      ['cloud_api', 'Meta WhatsApp Cloud API'],
      ['evolution', 'Evolution API'],
      ['callmebot', 'CallMeBot API']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if ((cfg?.provider ?? 'link_only') === val) {
        opt.selected = true;
      }
      provSelect.appendChild(opt);
    }

    const urlIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', placeholder: 'URL da API (opcional para link_only/cloud_api)' }
    });
    urlIn.value = cfg?.apiUrl ?? '';

    const tokenIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'password', placeholder: cfg?.apiToken ? `Atual: ${cfg.apiToken}` : 'API Token / Key' }
    });

    const phoneIdIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', placeholder: 'Phone Number ID (Meta Cloud)' }
    });
    phoneIdIn.value = cfg?.phoneNumberId ?? '';

    const instanceIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', placeholder: 'Instância (Evolution API)' }
    });
    instanceIn.value = cfg?.instanceName ?? '';

    const wrap = (lbl: string, el: HTMLElement, colClass: string): HTMLElement => {
      const c = DomHelper.createElement('div', { className: colClass });
      c.append(DomHelper.createElement('label', { className: 'form-label small mb-1', text: lbl }), el);
      return c;
    };

    form.append(
      wrap('Provedor', provSelect, 'col-12'),
      wrap('API URL', urlIn, 'col-12 col-md-6'),
      wrap('Token / API Key', tokenIn, 'col-12 col-md-6'),
      wrap('Phone Number ID', phoneIdIn, 'col-12 col-md-6'),
      wrap('Instância', instanceIn, 'col-12 col-md-6')
    );

    const btnCol = DomHelper.createElement('div', { className: 'col-12 mt-2' });
    btnCol.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-success btn-sm w-100 fw-semibold',
        attrs: { type: 'submit' },
        text: 'Salvar Configuração em Sessão'
      })
    );
    form.appendChild(btnCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          this.whatsappConfig = await this.api.setWhatsAppConfig({
            provider: provSelect.value as WhatsAppProvider,
            apiUrl: urlIn.value,
            apiToken: tokenIn.value || undefined,
            phoneNumberId: phoneIdIn.value,
            instanceName: instanceIn.value
          });
          DomHelper.showToast('Configuração do WhatsApp atualizada em memória!', 'success');
          if (this.lastUser) {
            await this.render(this.lastUser);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao configurar WhatsApp.', 'danger');
        }
      })();
    });

    body.appendChild(form);
    card.appendChild(body);
    return card;
  }

  private coinInput(value: number): HTMLInputElement {
    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', step: '1' }
    });
    input.value = String(value);
    return input;
  }

  private async runQuickTranslation(text: string): Promise<void> {
    if (!text.trim()) {
      DomHelper.showToast('Informe um texto em inglês para traduzir.', 'warning');
      return;
    }
    try {
      this.lastTranslation = await this.api.translateEnToPt(text);
      DomHelper.showToast('Texto traduzido com sucesso!', 'success');
      if (this.lastUser) {
        await this.render(this.lastUser);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao traduzir.', 'danger');
    }
  }
}
