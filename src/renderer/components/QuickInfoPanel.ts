import type {
  CampaignDTO,
  CampaignPlayerDTO,
  CharacterDTO,
  NotificationLogDTO,
  SessionDTO,
  UserDTO
} from '../../shared/types';
import { DiceRollResult, DomHelper } from '../utils/DomHelper.js';

export interface QuickInfoPanelState {
  currentUser: UserDTO;
  activeCampaign: CampaignDTO | null;
  linkedPlayers: CampaignPlayerDTO[];
  characters: CharacterDTO[];
  sessions: SessionDTO[];
  logs: NotificationLogDTO[];
}

/**
 * Painel direito compacto da mesa VTT (participantes, próxima sessão,
 * últimos acontecimentos, anotações do Mestre, rolador de dados e atalhos).
 */
export class QuickInfoPanel {
  private readonly container = DomHelper.byId<HTMLDivElement>('quick-info-panel');
  private readonly onNavigate: (viewKey: string) => void;

  private lastState: QuickInfoPanelState | null = null;
  private diceSectionHost: HTMLElement | null = null;
  private diceModifier = 0;
  private rollHistory: DiceRollResult[] = [];

  constructor(onNavigate: (viewKey: string) => void) {
    this.onNavigate = onNavigate;
  }

  public render(state: QuickInfoPanelState): void {
    this.lastState = state;
    DomHelper.clear(this.container);

    this.container.appendChild(this.buildNextSessionSection(state));
    this.container.appendChild(this.buildParticipantsSection(state));
    this.container.appendChild(this.buildRecentEventsSection(state));

    if (state.currentUser.role === 'DM') {
      this.container.appendChild(this.buildDmNotesSection(state));
    }

    const diceSection = this.buildDiceRollerSection();
    this.diceSectionHost = diceSection;
    this.container.appendChild(diceSection);
    this.container.appendChild(this.buildShortcutsSection(state.currentUser.role === 'DM'));
  }

  private refreshDiceRollerSection(): void {
    if (!this.diceSectionHost || !this.diceSectionHost.parentElement) {
      if (this.lastState) {
        this.render(this.lastState);
      }
      return;
    }
    const updated = this.buildDiceRollerSection();
    this.diceSectionHost.replaceWith(updated);
    this.diceSectionHost = updated;
  }

  public recordExternalRoll(result: DiceRollResult): void {
    this.rollHistory = [result, ...this.rollHistory].slice(0, 6);
    this.refreshDiceRollerSection();
  }

  private buildNextSessionSection(state: QuickInfoPanelState): HTMLElement {
    const section = DomHelper.createElement('section', { className: 'vtt-quick-section' });
    const camp = state.activeCampaign;

    const header = DomHelper.createElement('div', {
      className: 'vtt-quick-title',
      children: [
        DomHelper.createElement('span', {
          children: [DomHelper.icon('bi-calendar-event', 'me-1'), 'Próxima Sessão']
        }),
        camp
          ? DomHelper.createElement('span', {
              className: DomHelper.getStatusBadgeClass(camp.status),
              text: camp.status
            })
          : null
      ]
    });
    section.appendChild(header);

    if (!camp) {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Nenhuma campanha selecionada.'
        })
      );
      return section;
    }

    const scheduledSessions = state.sessions
      .filter((s) => s.status === 'AGENDADA')
      .sort((a, b) => Date.parse(a.sessionDate) - Date.parse(b.sessionDate));
    const now = Date.now();
    const nextScheduled =
      scheduledSessions.find((s) => Date.parse(s.sessionDate) >= now) ?? scheduledSessions[0] ?? null;

    const targetDate = nextScheduled?.sessionDate ?? camp.nextSessionAt;
    const nextAt = targetDate ? DomHelper.formatDateTime(targetDate) : 'Data a definir';

    section.appendChild(
      DomHelper.createElement('div', {
        className: 'small fw-semibold mb-1',
        text: nextAt
      })
    );

    if (nextScheduled) {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted mb-1',
          text: `Sessão #${nextScheduled.sessionNumber} • ${scheduledSessions.length} agendada(s)`
        })
      );
    }

    const openBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm w-100 mt-1 py-1 xsmall',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-calendar2-week', 'me-1'), 'Abrir Sessões']
    });
    openBtn.addEventListener('click', () => this.onNavigate('sessions'));
    section.appendChild(openBtn);

    return section;
  }

  private buildParticipantsSection(state: QuickInfoPanelState): HTMLElement {
    const section = DomHelper.createElement('section', { className: 'vtt-quick-section' });

    section.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-quick-title',
        children: [
          DomHelper.createElement('span', {
            children: [DomHelper.icon('bi-people', 'me-1'), 'Participantes']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: String(state.linkedPlayers.length)
          })
        ]
      })
    );

    if (!state.activeCampaign || state.linkedPlayers.length === 0) {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: state.activeCampaign
            ? 'Nenhum jogador vinculado ainda.'
            : 'Selecione uma campanha.'
        })
      );
      return section;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-1' });
    for (const lp of state.linkedPlayers.slice(0, 8)) {
      const char = state.characters.find((c) => c.playerId === lp.playerId);
      const row = DomHelper.createElement('div', {
        className: 'd-flex align-items-center justify-content-between gap-2 py-1 border-bottom border-secondary-subtle',
        children: [
          DomHelper.createElement('div', {
            className: 'min-w-0',
            children: [
              DomHelper.createElement('div', {
                className: 'xsmall fw-semibold text-truncate',
                text: lp.playerName
              }),
              DomHelper.createElement('div', {
                className: 'xsmall vtt-muted text-truncate',
                text: char ? `${char.name} (Nv ${char.level})` : 'Sem personagem'
              })
            ]
          }),
          DomHelper.createElement('span', {
            className: lp.isActive ? 'vtt-badge vtt-badge-success' : 'vtt-badge vtt-badge-neutral',
            text: lp.isActive ? 'Ativo' : 'Inativo'
          })
        ]
      });
      list.appendChild(row);
    }

    section.appendChild(list);
    return section;
  }

  private buildRecentEventsSection(state: QuickInfoPanelState): HTMLElement {
    const section = DomHelper.createElement('section', { className: 'vtt-quick-section' });

    section.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-quick-title',
        children: [
          DomHelper.createElement('span', {
            children: [DomHelper.icon('bi-journal-text', 'me-1'), 'Últimos Acontecimentos']
          })
        ]
      })
    );

    const sortedSessions = state.sessions
      .filter((s) => s.status === 'CONCLUIDA')
      .sort((a, b) => b.sessionNumber - a.sessionNumber);
    const latestSession = sortedSessions[0];
    const latestLog = state.logs[0];

    if (!latestSession && !latestLog) {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Nenhuma sessão ou evento registrado.'
        })
      );
      return section;
    }

    if (latestSession) {
      const snippet =
        latestSession.summary.length > 130
          ? `${latestSession.summary.slice(0, 130)}…`
          : latestSession.summary;

      section.appendChild(
        DomHelper.createElement('div', {
          className: 'mb-2',
          children: [
            DomHelper.createElement('div', {
              className: 'xsmall fw-semibold text-gold',
              text: `Sessão #${latestSession.sessionNumber} • +${latestSession.xpDistributed} XP`
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted',
              text: snippet || 'Sem resumo.'
            })
          ]
        })
      );
    }

    if (latestLog) {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted pt-1 border-top border-secondary-subtle text-truncate',
          text: `Aviso (${latestLog.status}): ${latestLog.playerName ?? latestLog.recipientPhone}`
        })
      );
    }

    return section;
  }

  private buildDmNotesSection(state: QuickInfoPanelState): HTMLElement {
    const section = DomHelper.createElement('section', { className: 'vtt-quick-section' });
    const campId = state.activeCampaign?.id ?? 0;
    const storageKey = `vtt_dm_notes_c${campId}_u${state.currentUser.id}`;

    const statusBadge = DomHelper.createElement('span', {
      className: 'xsmall vtt-muted',
      text: campId > 0 ? 'Salvo local' : ''
    });

    section.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-quick-title',
        children: [
          DomHelper.createElement('span', {
            children: [DomHelper.icon('bi-feather', 'me-1'), 'Anotações do Mestre']
          }),
          statusBadge
        ]
      })
    );

    if (campId === 0) {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Selecione uma campanha para registrar notas rápidas da sessão.'
        })
      );
      return section;
    }

    const textarea = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm xsmall',
      attrs: {
        rows: '3',
        maxlength: '4000',
        placeholder: 'Iniciativa, ganchos, nomes de NPCs improvisados...'
      }
    });

    try {
      textarea.value = window.localStorage.getItem(storageKey) ?? '';
    } catch {
      textarea.value = '';
    }

    let saveTimer: number | undefined;
    textarea.addEventListener('input', () => {
      statusBadge.textContent = 'Digitando...';
      if (saveTimer !== undefined) {
        window.clearTimeout(saveTimer);
      }
      saveTimer = window.setTimeout(() => {
        try {
          window.localStorage.setItem(storageKey, textarea.value);
          statusBadge.textContent = 'Salvo';
        } catch {
          statusBadge.textContent = 'Erro ao salvar';
        }
      }, 350);
    });

    section.appendChild(textarea);
    return section;
  }

  private buildDiceRollerSection(): HTMLElement {
    const section = DomHelper.createElement('section', { className: 'vtt-quick-section' });

    const modSelect = DomHelper.createElement('select', {
      className: 'form-select form-select-sm py-0 px-1 xsmall',
      attrs: { 'aria-label': 'Modificador da rolagem' }
    });
    modSelect.style.width = '72px';
    for (let m = -5; m <= 12; m++) {
      const opt = DomHelper.createElement('option', {
        text: m >= 0 ? `Mod +${m}` : `Mod ${m}`,
        attrs: { value: String(m) }
      });
      if (m === this.diceModifier) {
        opt.selected = true;
      }
      modSelect.appendChild(opt);
    }
    modSelect.addEventListener('change', () => {
      this.diceModifier = Number(modSelect.value);
    });

    section.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-quick-title',
        children: [
          DomHelper.createElement('span', {
            children: [DomHelper.icon('bi-dice-5-fill', 'me-1'), 'Rolador Rápido']
          }),
          modSelect
        ]
      })
    );

    const diceGrid = DomHelper.createElement('div', { className: 'vtt-dice-grid mb-2' });
    for (const sides of [4, 6, 8, 10, 12, 20, 100]) {
      const btn = DomHelper.createElement('button', {
        className: 'vtt-dice-btn',
        attrs: { type: 'button' },
        text: `d${sides}`
      });
      btn.addEventListener('click', () => {
        const result = DomHelper.rollDice(sides, 1, this.diceModifier);
        this.rollHistory = [result, ...this.rollHistory].slice(0, 5);
        this.refreshDiceRollerSection();
      });
      diceGrid.appendChild(btn);
    }

    const clearBtn = DomHelper.createElement('button', {
      className: 'vtt-dice-btn vtt-muted',
      attrs: { type: 'button', title: 'Limpar histórico' },
      children: [DomHelper.icon('bi-eraser')]
    });
    clearBtn.addEventListener('click', () => {
      this.rollHistory = [];
      this.refreshDiceRollerSection();
    });
    diceGrid.appendChild(clearBtn);
    section.appendChild(diceGrid);

    const latest = this.rollHistory[0];
    if (latest) {
      const totalClass = latest.isNatural20
        ? 'vtt-dice-total is-crit'
        : latest.isNatural1
          ? 'vtt-dice-total is-fumble'
          : 'vtt-dice-total';

      const resultBox = DomHelper.createElement('div', {
        className: 'vtt-dice-result d-flex align-items-center justify-content-between gap-2 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', {
                className: 'xsmall fw-semibold',
                text: `${latest.formula}${latest.visibility === 'gm' ? ' • [MESTRE]' : ''}${latest.isNatural20 ? ' • Crítico!' : latest.isNatural1 ? ' • Falha!' : ''}`
              }),
              DomHelper.createElement('div', {
                className: 'xsmall vtt-muted',
                text: `Dado: [${latest.rolls.join(', ')}]${latest.chosenRoll !== undefined && latest.rolls.length > 1 ? ` → ${latest.chosenRoll}` : ''} • ${latest.timestamp}`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: totalClass,
            text: String(latest.total)
          })
        ]
      });
      section.appendChild(resultBox);

      if (this.rollHistory.length > 1) {
        const hist = DomHelper.createElement('div', { className: 'vstack gap-1' });
        for (const r of this.rollHistory.slice(1, 4)) {
          hist.appendChild(
            DomHelper.createElement('div', {
              className: 'd-flex justify-content-between xsmall vtt-muted',
              children: [
                DomHelper.createElement('span', { text: `${r.formula} (${r.rolls[0]})` }),
                DomHelper.createElement('strong', { className: 'text-light', text: String(r.total) })
              ]
            })
          );
        }
        section.appendChild(hist);
      }
    } else {
      section.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted text-center',
          text: 'Clique em um dado para rolar.'
        })
      );
    }

    return section;
  }

  private buildShortcutsSection(isDm: boolean): HTMLElement {
    const section = DomHelper.createElement('section', { className: 'vtt-quick-section' });

    section.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-quick-title',
        children: [
          DomHelper.createElement('span', {
            children: [DomHelper.icon('bi-compass', 'me-1'), 'Atalhos']
          })
        ]
      })
    );

    const grid = DomHelper.createElement('div', { className: 'row g-1' });
    const shortcuts: Array<[string, string, string]> = [
      ['characters', 'Fichas', 'bi-person-vcard'],
      ['inventory', 'Mochila', 'bi-backpack2'],
      ['monsters', 'Bestiário', 'bi-shield-shaded'],
      ['tools', isDm ? 'Ferramentas' : 'Dados', 'bi-dice-6']
    ];

    for (const [view, label, icon] of shortcuts) {
      const col = DomHelper.createElement('div', { className: 'col-6' });
      const btn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm w-100 xsmall py-1',
        attrs: { type: 'button' },
        children: [DomHelper.icon(icon, 'me-1'), label]
      });
      btn.addEventListener('click', () => this.onNavigate(view));
      col.appendChild(btn);
      grid.appendChild(col);
    }

    section.appendChild(grid);
    return section;
  }
}
