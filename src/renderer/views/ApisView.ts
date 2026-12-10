import type {
  AdventureAtmosphereDTO,
  ApiIntegrationsConfigDTO,
  CampaignDTO,
  DndApiSearchResult,
  DndSearchCategory,
  FreesoundResultDTO,
  NotificationLogDTO,
  TranslationResult,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { AudioManager } from '../services/AudioManager.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface ApisViewState {
  currentUser: UserDTO;
  activeCampaign: CampaignDTO | null;
  logs: NotificationLogDTO[];
}

/**
 * View dedicada às 4 APIs Externas:
 * consulta detalhada D&D 5e (RF08), tradutor EN→PT-BR (RF09),
 * clima/ambientação Open-Meteo (RF11) e histórico de logs WhatsApp (RF10).
 */
export class ApisView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-apis');
  private readonly api: ApiClient;

  private searchCategory: DndSearchCategory = 'spells';
  private searchQuery = '';
  private dndResults: DndApiSearchResult[] = [];
  private detailedResult: DndApiSearchResult | null = null;
  private lastTranslation: TranslationResult | null = null;
  private lastAtmosphere: AdventureAtmosphereDTO | null = null;
  private freesoundConfigured: boolean | null = null;
  private integrationsConfig: ApiIntegrationsConfigDTO | null = null;
  private showFreesoundKeyPanel = false;
  private freesoundTestQuery = 'sword';
  private freesoundTestResults: FreesoundResultDTO[] = [];
  private lastState: ApisViewState | null = null;

  constructor(api: ApiClient) {
    this.api = api;
  }

  public async render(state: ApisViewState): Promise<void> {
    this.lastState = state;
    const isDm = state.currentUser.role === 'DM';
    DomHelper.clear(this.container);

    try {
      const fsStatus = await this.api.getFreesoundStatus();
      this.freesoundConfigured = fsStatus.configured;
    } catch {
      this.freesoundConfigured = false;
    }

    if (isDm) {
      try {
        this.integrationsConfig = await this.api.getIntegrationsConfig();
      } catch {
        this.integrationsConfig = null;
      }
    } else {
      this.integrationsConfig = null;
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Integrações & APIs da Mesa',
        'Consulta D&D 5e, tradução EN→PT-BR em tempo real, ambientação climática, Freesound SFX e logs WhatsApp.',
        'bi-globe2'
      )
    );

    const grid = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    leftCol.appendChild(this.buildDndRulesCard());
    leftCol.appendChild(this.buildTranslationCard());

    rightCol.appendChild(this.buildAtmosphereCard());
    rightCol.appendChild(this.buildFreesoundCard(isDm));
    rightCol.appendChild(this.buildWhatsAppLogsCard(state));

    grid.append(leftCol, rightCol);
    this.container.appendChild(grid);
  }

  private buildDndRulesCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-book-half'), 'Consulta D&D 5e (dnd5eapi.co)']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: 'RF08 • Pública'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2 mb-3' });
    const catSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['spells', 'Magias'],
      ['monsters', 'Monstros'],
      ['equipment', 'Equipamentos']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if (this.searchCategory === val) {
        opt.selected = true;
      }
      catSelect.appendChild(opt);
    }

    const queryIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', placeholder: 'Ex.: fireball, goblin, longsword...' }
    });
    queryIn.value = this.searchQuery;

    const searchBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm w-100',
      attrs: { type: 'submit' },
      children: [DomHelper.icon('bi-search', 'me-1'), 'Consultar']
    });

    const catCol = DomHelper.createElement('div', { className: 'col-12 col-sm-4' });
    catCol.appendChild(catSelect);
    const qCol = DomHelper.createElement('div', { className: 'col-8 col-sm-5' });
    qCol.appendChild(queryIn);
    const bCol = DomHelper.createElement('div', { className: 'col-4 col-sm-3' });
    bCol.appendChild(searchBtn);
    form.append(catCol, qCol, bCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.searchCategory = catSelect.value as DndSearchCategory;
      this.searchQuery = queryIn.value;
      void (async () => {
        try {
          searchBtn.disabled = true;
          this.detailedResult = null;
          this.dndResults = await this.api.searchDnd(this.searchCategory, this.searchQuery);
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro na API D&D 5e.', 'danger');
        } finally {
          searchBtn.disabled = false;
        }
      })();
    });

    card.appendChild(form);

    if (this.detailedResult) {
      card.appendChild(this.buildDetailedResultBox(this.detailedResult));
    }

    if (this.dndResults.length === 0) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Pesquise magias, monstros ou equipamentos em inglês para inspecionar estatísticas e traduzir descrições.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const item of this.dndResults.slice(0, 8)) {
      const descText = this.extractDndDescription(item);

      const box = DomHelper.createElement('div', {
        className: 'vtt-subcard p-2 px-3',
        children: [
          DomHelper.createElement('div', {
            className: 'vtt-card-row align-items-center mb-1',
            children: [
              DomHelper.createElement('strong', {
                className: 'small text-gold vtt-card-row-content vtt-wrap-text',
                text: item.name
              }),
              DomHelper.createElement('span', {
                className: 'vtt-badge vtt-badge-neutral flex-shrink-0',
                text: item.category
              })
            ]
          }),
          DomHelper.createElement('div', { className: 'xsmall vtt-muted vtt-wrap-text mb-2', text: item.summary }),
          descText
            ? DomHelper.createElement('p', {
                className: 'xsmall rpg-pre mb-2',
                text: descText.length > 360 ? `${descText.slice(0, 360)}…` : descText
              })
            : null
        ]
      });

      const acts = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2' });

      const detailBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm xsmall',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-eye', 'me-1'), 'Ver Detalhes']
      });
      detailBtn.addEventListener('click', () => void this.loadDetail(item));

      const trBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm xsmall',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-translate', 'me-1'), 'Enviar p/ Tradutor']
      });
      trBtn.addEventListener('click', () => {
        void this.runTranslation(descText || `${item.name}: ${item.summary}`);
      });

      acts.append(detailBtn, trBtn);
      box.appendChild(acts);
      list.appendChild(box);
    }

    card.appendChild(list);
    return card;
  }

  private buildDetailedResultBox(item: DndApiSearchResult): HTMLElement {
    const raw = item.rawDetails;
    const details = DomHelper.createElement('div', {
      className: 'vtt-statblock is-npc mb-3'
    });

    const closeBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm xsmall flex-shrink-0',
      attrs: { type: 'button' },
      text: 'Fechar'
    });
    closeBtn.addEventListener('click', () => {
      this.detailedResult = null;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });

    details.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-row mb-2',
        children: [
          DomHelper.createElement('div', {
            className: 'vtt-card-row-content min-w-0',
            children: [
              DomHelper.createElement('div', { className: 'fw-bold text-gold vtt-wrap-text', text: item.name }),
              DomHelper.createElement('div', { className: 'xsmall vtt-muted vtt-wrap-text', text: item.summary })
            ]
          }),
          closeBtn
        ]
      })
    );

    const facts: string[] = [];
    if (typeof raw.level === 'number') facts.push(`Nível: ${raw.level}`);
    if (typeof raw.casting_time === 'string') facts.push(`Conjuração: ${raw.casting_time}`);
    if (typeof raw.range === 'string') facts.push(`Alcance: ${raw.range}`);
    if (typeof raw.duration === 'string') facts.push(`Duração: ${raw.duration}`);
    if (typeof raw.challenge_rating !== 'undefined') facts.push(`ND: ${String(raw.challenge_rating)}`);
    if (typeof raw.hit_points === 'number') facts.push(`PV: ${raw.hit_points}`);
    if (typeof raw.weight === 'number') facts.push(`Peso: ${raw.weight} lb`);

    if (facts.length > 0) {
      details.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall text-gold mb-2',
          text: facts.join(' • ')
        })
      );
    }

    const fullText = this.extractDndDescription(item);
    if (fullText) {
      details.appendChild(
        DomHelper.createElement('p', {
          className: 'small rpg-pre mb-2',
          text: fullText.slice(0, 1400)
        })
      );
    }

    const trFullBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold-outline btn-sm xsmall',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-translate', 'me-1'), 'Traduzir Descrição Completa']
    });
    trFullBtn.addEventListener('click', () => {
      void this.runTranslation(fullText || `${item.name}: ${item.summary}`);
    });
    details.appendChild(trFullBtn);

    return details;
  }

  private extractDndDescription(item: DndApiSearchResult): string {
    const raw = item.rawDetails;
    if (Array.isArray(raw.desc)) {
      return (raw.desc as unknown[]).map(String).join('\n');
    }
    if (Array.isArray(raw.actions)) {
      return (raw.actions as Array<Record<string, unknown>>)
        .slice(0, 5)
        .map((a) => `${String(a.name ?? 'Ação')}: ${String(a.desc ?? '')}`)
        .join('\n');
    }
    return '';
  }

  private buildTranslationCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-translate'), 'Tradutor EN → PT-BR (MyMemory)']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: 'RF09 • Pública'
          })
        ]
      })
    );

    const inputArea = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm mb-2',
      attrs: {
        rows: '3',
        maxlength: '5000',
        placeholder: 'Cole descrições de magias, monstros ou equipamentos em inglês...'
      }
    });
    inputArea.value = this.lastTranslation?.originalText ?? '';

    const translateBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm mb-3',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-translate', 'me-1'), 'Traduzir para Português']
    });
    translateBtn.addEventListener('click', () => void this.runTranslation(inputArea.value));

    card.append(inputArea, translateBtn);

    if (this.lastTranslation) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-3',
          children: [
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted mb-1',
              text: `Provedor: ${this.lastTranslation.provider}`
            }),
            DomHelper.createElement('div', {
              className: 'small rpg-pre',
              text: this.lastTranslation.translatedText
            })
          ]
        })
      );
    }

    return card;
  }

  private buildAtmosphereCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-cloud-sun-fill'), 'Ambientação Climática (Open-Meteo)']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: 'RF11 • Pública'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'input-group input-group-sm mb-3' });
    const cityIn = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: {
        type: 'text',
        required: 'true',
        maxlength: '120',
        placeholder: 'Cidade real (ex.: Curitiba, Londres, Reykjavik)...'
      }
    });
    const weatherBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold-outline',
      attrs: { type: 'submit' },
      text: 'Gerar Clima'
    });
    form.append(cityIn, weatherBtn);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          weatherBtn.disabled = true;
          this.lastAtmosphere = await this.api.getAtmosphere(cityIn.value);
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao consultar clima.', 'danger');
        } finally {
          weatherBtn.disabled = false;
        }
      })();
    });

    card.appendChild(form);

    if (this.lastAtmosphere) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-3',
          children: [
            DomHelper.createElement('div', {
              className: 'small fw-bold text-gold mb-1',
              text: `${this.lastAtmosphere.locationName} • ${this.lastAtmosphere.temperatureC}°C • Vento ${this.lastAtmosphere.windSpeedKmh} km/h`
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted mb-2',
              text: `Condição: ${this.lastAtmosphere.weatherDescriptionPt}`
            }),
            DomHelper.createElement('p', {
              className: 'small rpg-pre mb-0',
              text: this.lastAtmosphere.rpgHook
            })
          ]
        })
      );
    } else {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Consulte o clima de uma localidade real para gerar um gancho narrativo imediato.'
        })
      );
    }

    return card;
  }

  private buildWhatsAppLogsCard(state: ApisViewState): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-whatsapp'), 'Logs WhatsApp da Campanha']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: state.activeCampaign ? `${state.logs.length} log(s)` : 'RF10'
          })
        ]
      })
    );

    if (!state.activeCampaign) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Selecione uma campanha para visualizar o histórico de notificações enviadas.'
        })
      );
      return card;
    }

    if (state.logs.length === 0) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: `Nenhum aviso WhatsApp registrado em "${state.activeCampaign.name}".`
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const log of state.logs.slice(0, 12)) {
      const recipientLabel = log.playerName ?? log.recipientPhone;
      const logMeta = `${DomHelper.formatDateTime(log.sentAt)} • ${log.responseInfo}`;
      list.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3',
          children: [
            DomHelper.createElement('div', {
              className: 'vtt-card-row align-items-center',
              children: [
                DomHelper.createElement('strong', {
                  className: 'small vtt-truncate-line vtt-card-row-content',
                  text: recipientLabel,
                  attrs: { title: recipientLabel }
                }),
                DomHelper.createElement('span', {
                  className: `${DomHelper.getStatusBadgeClass(log.status)} flex-shrink-0`,
                  text: log.status
                })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted vtt-truncate-line',
              text: logMeta,
              attrs: { title: logMeta }
            }),
            DomHelper.createElement('div', {
              className: 'xsmall mt-1 vtt-wrap-text',
              text: log.message
            })
          ]
        })
      );
    }

    card.appendChild(list);
    return card;
  }

  private buildFreesoundCard(isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });
    const isConfigured = Boolean(this.freesoundConfigured);
    const fsMeta = this.integrationsConfig?.freesound;
    const statusText = isConfigured
      ? fsMeta
        ? `Configurada (${DomHelper.formatApiSourceLabel(fsMeta.source)})`
        : 'Configurada'
      : 'Não configurada';

    const headerRight = DomHelper.createElement('div', {
      className: 'd-flex align-items-center gap-2 flex-shrink-0',
      children: [
        DomHelper.createElement('span', {
          className: `vtt-badge ${isConfigured ? 'vtt-badge-success' : 'vtt-badge-warning'}`,
          text: statusText
        })
      ]
    });

    if (isDm) {
      const cfgToggleBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall',
        attrs: { type: 'button', title: 'Configurar chave da Freesound API' },
        children: [
          DomHelper.icon('bi-key-fill', 'me-1'),
          this.showFreesoundKeyPanel ? 'Ocultar' : 'Chave'
        ]
      });
      cfgToggleBtn.addEventListener('click', () => {
        this.showFreesoundKeyPanel = !this.showFreesoundKeyPanel;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      headerRight.appendChild(cfgToggleBtn);
    }

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-soundwave'), 'Freesound API (SFX)']
          }),
          headerRight
        ]
      })
    );

    if (isDm && (!isConfigured || this.showFreesoundKeyPanel)) {
      const keyBox = DomHelper.createElement('form', { className: 'vtt-subcard p-2 px-3 mb-3' });
      keyBox.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted mb-2',
          text: fsMeta?.maskedApiKey
            ? `Chave atual (${DomHelper.formatApiSourceLabel(fsMeta.source)}): ${fsMeta.maskedApiKey}. Cole abaixo para substituir:`
            : 'Cole sua FREESOUND_API_KEY abaixo (obtenha gratuitamente em freesound.org/apiv2/apply/). Não é necessário reiniciar o app.'
        })
      );

      const secretField = DomHelper.createSecretInputGroup({
        placeholder: fsMeta?.maskedApiKey ? `Atual: ${fsMeta.maskedApiKey}` : 'Cole sua FREESOUND_API_KEY',
        maxLength: 300
      });
      const keyActions = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2 mt-2' });
      const saveKeyBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm flex-grow-1',
        attrs: { type: 'submit' },
        children: [DomHelper.icon('bi-check2-circle', 'me-1'), 'Salvar Chave']
      });
      keyActions.appendChild(saveKeyBtn);

      if (fsMeta?.source === 'app') {
        const clearBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button' },
          text: 'Limpar'
        });
        clearBtn.addEventListener('click', () => {
          void (async () => {
            try {
              await this.api.resetIntegrationsConfig('freesound');
              this.showFreesoundKeyPanel = false;
              DomHelper.showToast('Chave salva no app removida.', 'info');
              if (this.lastState) {
                await this.render(this.lastState);
              }
            } catch (error) {
              DomHelper.showToast(
                error instanceof Error ? error.message : 'Erro ao limpar chave Freesound.',
                'danger'
              );
            }
          })();
        });
        keyActions.appendChild(clearBtn);
      }

      keyBox.append(secretField.group, keyActions);
      keyBox.addEventListener('submit', (event) => {
        event.preventDefault();
        const rawKey = secretField.input.value.trim();
        if (!rawKey) {
          DomHelper.showToast('Informe a FREESOUND_API_KEY antes de salvar.', 'warning');
          return;
        }
        void (async () => {
          try {
            saveKeyBtn.disabled = true;
            await this.api.saveIntegrationsConfig({ freesoundApiKey: rawKey });
            this.showFreesoundKeyPanel = false;
            DomHelper.showToast('Chave da Freesound API salva e ativada!', 'success');
            if (this.lastState) {
              await this.render(this.lastState);
            }
          } catch (error) {
            DomHelper.showToast(
              error instanceof Error ? error.message : 'Erro ao salvar chave Freesound.',
              'danger'
            );
          } finally {
            saveKeyBtn.disabled = false;
          }
        })();
      });

      card.appendChild(keyBox);
    } else if (!isConfigured) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted mb-2',
          text: 'Peça ao Mestre (DM) para configurar a chave Freesound nas configurações do aplicativo.'
        })
      );
    }

    const form = DomHelper.createElement('form', { className: 'input-group input-group-sm mb-3' });
    const queryIn = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: {
        type: 'text',
        required: 'true',
        maxlength: '120',
        placeholder: 'Ex.: sword, tavern, thunder...'
      }
    });
    queryIn.value = this.freesoundTestQuery;

    const testBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold-outline',
      attrs: { type: 'submit' },
      text: 'Testar Busca'
    });
    form.append(queryIn, testBtn);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.freesoundTestQuery = queryIn.value.trim();
      void (async () => {
        try {
          testBtn.disabled = true;
          this.freesoundTestResults = await this.api.searchFreesound(this.freesoundTestQuery, 30, 5);
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Erro ao testar Freesound API.',
            'danger'
          );
        } finally {
          testBtn.disabled = false;
        }
      })();
    });

    card.appendChild(form);

    if (this.freesoundTestResults.length > 0) {
      const audioManager = AudioManager.getInstance();
      const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
      for (const item of this.freesoundTestResults) {
        const previewUrl = item.previewMp3 || item.previewOgg;
        const licenseLabel = item.license || 'CC';
        const previewBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall flex-shrink-0',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-play-fill', 'me-1'), 'Ouvir']
        });
        previewBtn.disabled = !previewUrl;
        previewBtn.addEventListener('click', () => {
          if (previewUrl) {
            audioManager.playSfx(previewUrl, 0.8);
          }
        });

        list.appendChild(
          DomHelper.createElement('div', {
            className: 'vtt-subcard p-2 px-3 vtt-card-row align-items-center',
            children: [
              DomHelper.createElement('div', {
                className: 'vtt-card-row-content min-w-0',
                children: [
                  DomHelper.createElement('div', {
                    className: 'small fw-semibold vtt-wrap-text',
                    text: item.name,
                    attrs: { title: item.name }
                  }),
                  DomHelper.createElement('div', {
                    className: 'xsmall vtt-muted vtt-wrap-text',
                    text: `${item.duration.toFixed(1)}s • ${item.username}`
                  }),
                  DomHelper.createElement('div', {
                    className: 'xsmall vtt-muted vtt-truncate-line',
                    text: licenseLabel,
                    attrs: { title: licenseLabel }
                  })
                ]
              }),
              DomHelper.createElement('div', {
                className: 'vtt-card-row-actions flex-shrink-0',
                children: [previewBtn]
              })
            ]
          })
        );
      }
      card.appendChild(list);
    }

    return card;
  }

  private async loadDetail(item: DndApiSearchResult): Promise<void> {
    try {
      this.detailedResult = await this.api.getDndDetail(item.category, item.index);
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao carregar detalhes.', 'danger');
    }
  }

  private async runTranslation(text: string): Promise<void> {
    if (!text.trim()) {
      DomHelper.showToast('Informe um texto em inglês para traduzir.', 'warning');
      return;
    }
    try {
      this.lastTranslation = await this.api.translateEnToPt(text.slice(0, 5000));
      DomHelper.showToast('Texto traduzido para PT-BR!', 'success');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao traduzir texto.', 'danger');
    }
  }
}
