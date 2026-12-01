import type {
  AdventureAtmosphereDTO,
  CampaignDTO,
  CampaignPlayerDTO,
  CharacterDTO,
  NotificationLogDTO,
  SessionDTO,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface OverviewViewState {
  currentUser: UserDTO;
  campaigns: CampaignDTO[];
  activeCampaign: CampaignDTO | null;
  linkedPlayers: CampaignPlayerDTO[];
  characters: CharacterDTO[];
  sessions: SessionDTO[];
  logs: NotificationLogDTO[];
}

export interface OverviewViewCallbacks {
  onNavigate: (viewKey: string) => void;
  onNewCampaign?: () => void;
  onOpenCharacterInventory?: (characterId: number) => void;
}

/**
 * View principal de Visão Geral da Campanha (experiência de mesa aberta estilo Roll20).
 */
export class OverviewView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-overview');
  private readonly api: ApiClient;
  private readonly callbacks: OverviewViewCallbacks;

  private atmosphereByCampaign = new Map<number, AdventureAtmosphereDTO>();
  private lastState: OverviewViewState | null = null;

  constructor(api: ApiClient, callbacks: OverviewViewCallbacks) {
    this.api = api;
    this.callbacks = callbacks;
  }

  public async render(state: OverviewViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const isDm = state.currentUser.role === 'DM';
    const camp = state.activeCampaign;

    if (!camp) {
      this.container.appendChild(
        DomHelper.createSectionHeader(
          'Visão Geral da Campanha',
          'Nenhuma campanha selecionada no momento.',
          'bi-compass-fill'
        )
      );

      const actionBtn = isDm
        ? DomHelper.createElement('button', {
            className: 'btn btn-vtt-gold btn-sm',
            attrs: { type: 'button' },
            children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Criar Primeira Campanha']
          })
        : undefined;

      if (actionBtn) {
        actionBtn.addEventListener('click', () => {
          if (this.callbacks.onNewCampaign) {
            this.callbacks.onNewCampaign();
          } else {
            this.callbacks.onNavigate('settings');
          }
        });
      }

      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-map',
          isDm ? 'Comece sua primeira aventura' : 'Você ainda não está em uma campanha',
          isDm
            ? 'Crie uma campanha em Configurações para reunir jogadores, personagens, sessões e bestiário.'
            : 'Peça ao Mestre para vincular seu e-mail ou perfil de jogador a uma campanha ativa.',
          actionBtn
        )
      );
      return;
    }

    this.container.appendChild(this.buildCampaignBanner(camp, isDm));
    this.container.appendChild(this.buildMetricsRow(state, camp));

    const contentGrid = DomHelper.createElement('div', { className: 'row g-4 mt-1' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-8 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-4 vstack gap-4' });

    leftCol.appendChild(this.buildCharactersSection(state.characters));
    rightCol.appendChild(this.buildRecentActivitySection(state.sessions, state.logs));

    contentGrid.append(leftCol, rightCol);
    this.container.appendChild(contentGrid);
  }

  private buildCampaignBanner(camp: CampaignDTO, isDm: boolean): HTMLElement {
    const banner = DomHelper.createElement('section', { className: 'vtt-campaign-banner mb-4' });

    const topRow = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-start gap-3 mb-3',
      children: [
        DomHelper.createElement('div', {
          className: 'min-w-0 flex-grow-1',
          children: [
            DomHelper.createElement('div', {
              className: 'd-flex flex-wrap align-items-center gap-2 mb-2',
              children: [
                DomHelper.createElement('span', {
                  className: DomHelper.getStatusBadgeClass(camp.status),
                  text: camp.status
                }),
                DomHelper.createElement('span', {
                  className: 'vtt-badge vtt-badge-gold',
                  text: camp.systemVersion
                }),
                DomHelper.createElement('span', {
                  className: 'vtt-badge vtt-badge-neutral',
                  text: `Criada em ${DomHelper.formatDateOnly(camp.createdAt)}`
                })
              ]
            }),
            DomHelper.createElement('h1', {
              className: 'h3 vtt-title text-gold mb-2',
              text: camp.name
            }),
            DomHelper.createElement('p', {
              className: 'small mb-0 rpg-pre',
              text: camp.description || 'Nenhuma descrição ou ambientação registrada para esta campanha.'
            })
          ]
        })
      ]
    });

    const bannerActions = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap gap-2 flex-shrink-0'
    });

    const journalBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-book-half', 'me-1'), 'Diário']
    });
    journalBtn.addEventListener('click', () => this.callbacks.onNavigate('journal'));
    bannerActions.appendChild(journalBtn);

    if (isDm) {
      const newCampaignBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Nova Campanha']
      });
      newCampaignBtn.addEventListener('click', () => {
        if (this.callbacks.onNewCampaign) {
          this.callbacks.onNewCampaign();
        } else {
          this.callbacks.onNavigate('settings');
        }
      });

      const editBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-sliders', 'me-1'), 'Gerenciar Mesa']
      });
      editBtn.addEventListener('click', () => this.callbacks.onNavigate('settings'));
      bannerActions.append(newCampaignBtn, editBtn);
    }

    topRow.appendChild(bannerActions);
    banner.appendChild(topRow);

    // Ambientação rápida (clima / gancho narrativo real via API Open-Meteo)
    const cachedAtmosphere = this.atmosphereByCampaign.get(camp.id);
    const ambientBar = DomHelper.createElement('div', {
      className: 'pt-3 border-top border-secondary-subtle d-flex flex-wrap align-items-center justify-content-between gap-2'
    });

    const ambientText = DomHelper.createElement('div', {
      className: 'xsmall vtt-muted d-flex align-items-center gap-2',
      children: [
        DomHelper.icon('bi-cloud-moon-fill', 'text-gold'),
        cachedAtmosphere
          ? `${cachedAtmosphere.locationName}: ${cachedAtmosphere.weatherDescriptionPt} (${cachedAtmosphere.temperatureC}°C) — ${cachedAtmosphere.rpgHook}`
          : 'Ambientação climática da sessão: consulte uma cidade para gerar clima narrativo.'
      ]
    });

    const cityGroup = DomHelper.createElement('form', {
      className: 'd-flex align-items-center gap-1 flex-shrink-0'
    });
    const cityIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'text',
        placeholder: 'Clima p/ cena (ex.: Londres)',
        maxlength: '80'
      }
    });
    cityIn.style.width = '180px';
    const cityBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'submit' },
      children: [DomHelper.icon('bi-cloud-sun', 'me-1'), 'Ambientar']
    });
    cityGroup.append(cityIn, cityBtn);

    cityGroup.addEventListener('submit', (event) => {
      event.preventDefault();
      const city = cityIn.value.trim();
      if (!city) {
        return;
      }
      void (async () => {
        try {
          cityBtn.disabled = true;
          const result = await this.api.getAtmosphere(city);
          this.atmosphereByCampaign.set(camp.id, result);
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Falha ao consultar ambientação.',
            'danger'
          );
        } finally {
          cityBtn.disabled = false;
        }
      })();
    });

    ambientBar.append(ambientText, cityGroup);
    banner.appendChild(ambientBar);

    return banner;
  }

  private buildMetricsRow(state: OverviewViewState, camp: CampaignDTO): HTMLElement {
    const dmLabel =
      state.currentUser.role === 'DM' && camp.userId === state.currentUser.id
        ? state.currentUser.username
        : `Mestre #${camp.userId}`;

    const avgLevel =
      state.characters.length > 0
        ? (
            state.characters.reduce((sum, ch) => sum + ch.level, 0) / state.characters.length
          ).toFixed(1)
        : '—';

    const playerCount = Math.max(camp.playerCount ?? 0, state.linkedPlayers.length);
    const completedSessions = state.sessions.filter((s) => s.status === 'CONCLUIDA');
    const scheduledSessions = state.sessions
      .filter((s) => s.status === 'AGENDADA')
      .sort((a, b) => Date.parse(a.sessionDate) - Date.parse(b.sessionDate));
    const now = Date.now();
    const nextScheduled =
      scheduledSessions.find((s) => Date.parse(s.sessionDate) >= now) ?? scheduledSessions[0] ?? null;

    const row = DomHelper.createElement('div', { className: 'row g-3' });
    const tiles: Array<[string, string, string, string]> = [
      ['Mestre da Mesa', dmLabel, 'bi-shield-check', camp.systemVersion],
      [
        'Nível Médio',
        avgLevel === '—' ? 'Sem fichas' : `Nível ${avgLevel}`,
        'bi-award-fill',
        `${state.characters.length} personagem(ns)`
      ],
      [
        'Jogadores',
        `${playerCount} participante(s)`,
        'bi-people-fill',
        `${state.linkedPlayers.filter((p) => p.isActive).length} ativo(s) na mesa`
      ],
      [
        'Próxima Sessão',
        DomHelper.formatDateTime(nextScheduled?.sessionDate ?? camp.nextSessionAt),
        'bi-calendar2-event-fill',
        `${completedSessions.length} concluída(s) • ${scheduledSessions.length} agendada(s)`
      ]
    ];

    for (const [label, value, icon, hint] of tiles) {
      const col = DomHelper.createElement('div', { className: 'col-12 col-sm-6 col-xxl-3' });
      col.appendChild(DomHelper.createStatTile(label, value, icon, hint));
      row.appendChild(col);
    }

    return row;
  }

  private buildCharactersSection(characters: CharacterDTO[]): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    const header = DomHelper.createElement('div', {
      className: 'vtt-card-header',
      children: [
        DomHelper.createElement('h2', {
          className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
          children: [DomHelper.icon('bi-person-vcard-fill'), 'Grupo de Aventureiros']
        }),
        (() => {
          const btn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm xsmall',
            attrs: { type: 'button' },
            text: 'Ver Fichas'
          });
          btn.addEventListener('click', () => this.callbacks.onNavigate('characters'));
          return btn;
        })()
      ]
    });
    card.appendChild(header);

    if (characters.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-person-plus',
          'Nenhum personagem nesta campanha',
          'Cadastre os heróis da mesa no módulo Personagens para acompanhar PV, CA e nível médio.'
        )
      );
      return card;
    }

    const grid = DomHelper.createElement('div', { className: 'row g-3' });
    for (const char of characters) {
      const hpPercent = char.hpMax > 0 ? (char.hpCurrent / char.hpMax) * 100 : 0;
      const xpInfo = DomHelper.getXpProgress(char.xp, char.level);

      const charCard = DomHelper.createElement('article', { className: 'vtt-char-card h-100 d-flex flex-column' });

      const top = DomHelper.createElement('div', {
        className: 'd-flex align-items-start gap-3 mb-3',
        children: [
          DomHelper.createElement('div', {
            className: 'vtt-portrait',
            children: [
              DomHelper.getInitials(char.name),
              DomHelper.createElement('span', {
                className: 'vtt-portrait-badge',
                children: [DomHelper.icon(DomHelper.getClassIcon(char.characterClass))]
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'min-w-0 flex-grow-1',
            children: [
              DomHelper.createElement('div', {
                className: 'fw-bold text-truncate',
                text: char.name
              }),
              DomHelper.createElement('div', {
                className: 'xsmall vtt-muted text-truncate',
                text: `${char.race} • ${char.characterClass} • Nv ${char.level}`
              }),
              DomHelper.createElement('div', {
                className: 'xsmall vtt-muted text-truncate',
                text: `Jogador: ${char.playerName ?? `#${char.playerId}`}`
              })
            ]
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-gold flex-shrink-0',
            text: `CA ${char.armorClass}`
          })
        ]
      });

      const vitals = DomHelper.createElement('div', {
        className: 'vstack gap-2 mb-3',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', {
                className: 'd-flex justify-content-between xsmall mb-1',
                children: [
                  DomHelper.createElement('span', { className: 'vtt-muted', text: 'Pontos de Vida' }),
                  DomHelper.createElement('span', {
                    className: 'fw-semibold',
                    text: `${char.hpCurrent} / ${char.hpMax}`
                  })
                ]
              }),
              DomHelper.createProgressBar(hpPercent, 'hp', `PV de ${char.name}`)
            ]
          }),
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', {
                className: 'd-flex justify-content-between xsmall mb-1',
                children: [
                  DomHelper.createElement('span', { className: 'vtt-muted', text: 'Experiência' }),
                  DomHelper.createElement('span', {
                    className: 'vtt-muted',
                    text: xpInfo.nextLevelXp
                      ? `${char.xp.toLocaleString('pt-BR')} / ${xpInfo.nextLevelXp.toLocaleString('pt-BR')}`
                      : `${char.xp.toLocaleString('pt-BR')} XP (Máx.)`
                  })
                ]
              }),
              DomHelper.createProgressBar(xpInfo.percent, 'xp', `XP de ${char.name}`)
            ]
          })
        ]
      });

      const footer = DomHelper.createElement('div', {
        className: 'mt-auto pt-2 border-top border-secondary-subtle d-flex gap-2'
      });

      const sheetBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm flex-grow-1 xsmall',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-person-lines-fill', 'me-1'), 'Ficha']
      });
      sheetBtn.addEventListener('click', () => this.callbacks.onNavigate('characters'));

      const invBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm flex-grow-1 xsmall',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-backpack2', 'me-1'), 'Inventário']
      });
      invBtn.addEventListener('click', () => {
        if (this.callbacks.onOpenCharacterInventory) {
          this.callbacks.onOpenCharacterInventory(char.id);
        } else {
          this.callbacks.onNavigate('inventory');
        }
      });

      footer.append(sheetBtn, invBtn);
      charCard.append(top, vitals, footer);

      const col = DomHelper.createElement('div', { className: 'col-12 col-md-6' });
      col.appendChild(charCard);
      grid.appendChild(col);
    }

    card.appendChild(grid);
    return card;
  }

  private buildRecentActivitySection(
    sessions: SessionDTO[],
    logs: NotificationLogDTO[]
  ): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    const header = DomHelper.createElement('div', {
      className: 'vtt-card-header',
      children: [
        DomHelper.createElement('h2', {
          className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
          children: [DomHelper.icon('bi-clock-history'), 'Atividades Recentes']
        }),
        (() => {
          const btn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm xsmall',
            attrs: { type: 'button' },
            text: 'Sessões'
          });
          btn.addEventListener('click', () => this.callbacks.onNavigate('sessions'));
          return btn;
        })()
      ]
    });
    card.appendChild(header);

    const completedSessions = sessions
      .filter((s) => s.status === 'CONCLUIDA')
      .sort((a, b) => b.sessionNumber - a.sessionNumber);
    const scheduledSessions = sessions
      .filter((s) => s.status === 'AGENDADA')
      .sort((a, b) => Date.parse(a.sessionDate) - Date.parse(b.sessionDate));
    const totalXp = completedSessions.reduce((acc, s) => acc + s.xpDistributed, 0);

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-subcard p-2 px-3 mb-3 d-flex justify-content-between align-items-center',
        children: [
          DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'XP total concedido' }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-gold',
            text: `${totalXp.toLocaleString('pt-BR')} XP`
          })
        ]
      })
    );

    if (completedSessions.length === 0 && scheduledSessions.length === 0 && logs.length === 0) {
      card.appendChild(
        DomHelper.createElement('p', {
          className: 'small vtt-muted mb-0',
          text: 'Nenhuma sessão ou notificação registrada até o momento.'
        })
      );
      return card;
    }

    const feed = DomHelper.createElement('div', { className: 'vstack gap-2' });

    for (const s of scheduledSessions.slice(0, 2)) {
      const item = DomHelper.createElement('div', {
        className: 'vtt-subcard vtt-subcard-hover p-2 px-3',
        children: [
          DomHelper.createElement('div', {
            className: 'd-flex justify-content-between align-items-center gap-2 mb-1',
            children: [
              DomHelper.createElement('span', {
                className: 'small fw-semibold',
                text: `Sessão #${s.sessionNumber}`
              }),
              DomHelper.createElement('span', {
                className: DomHelper.getStatusBadgeClass(s.status),
                text: 'AGENDADA'
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'xsmall vtt-muted mb-1',
            text: `Prevista para ${DomHelper.formatDateTime(s.sessionDate)}`
          }),
          DomHelper.createElement('div', {
            className: 'xsmall vtt-muted',
            text: s.summary
              ? s.summary.length > 150
                ? `${s.summary.slice(0, 150)}…`
                : s.summary
              : 'Sessão futura aguardando realização.'
          })
        ]
      });
      feed.appendChild(item);
    }

    for (const s of completedSessions.slice(0, 3)) {
      const item = DomHelper.createElement('div', {
        className: 'vtt-subcard vtt-subcard-hover p-2 px-3',
        children: [
          DomHelper.createElement('div', {
            className: 'd-flex justify-content-between align-items-center gap-2 mb-1',
            children: [
              DomHelper.createElement('span', {
                className: 'small fw-semibold',
                text: `Sessão #${s.sessionNumber}`
              }),
              DomHelper.createElement('span', {
                className: 'vtt-badge vtt-badge-gold',
                text: `+${s.xpDistributed} XP`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'xsmall vtt-muted mb-1',
            text: DomHelper.formatDateTime(s.sessionDate)
          }),
          DomHelper.createElement('div', {
            className: 'xsmall',
            text: s.summary.length > 150 ? `${s.summary.slice(0, 150)}…` : s.summary
          })
        ]
      });
      feed.appendChild(item);
    }

    for (const log of logs.slice(0, 2)) {
      feed.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3',
          children: [
            DomHelper.createElement('div', {
              className: 'd-flex justify-content-between align-items-center gap-2',
              children: [
                DomHelper.createElement('span', {
                  className: 'xsmall fw-semibold text-truncate',
                  text: `WhatsApp • ${log.playerName ?? log.recipientPhone}`
                }),
                DomHelper.createElement('span', {
                  className: DomHelper.getStatusBadgeClass(log.status),
                  text: log.status
                })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted',
              text: DomHelper.formatDateTime(log.sentAt)
            })
          ]
        })
      );
    }

    card.appendChild(feed);
    return card;
  }
}
