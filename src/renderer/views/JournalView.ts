import type {
  CampaignDTO,
  CharacterDTO,
  SessionDTO,
  UserDTO
} from '../../shared/types';
import { DomHelper } from '../utils/DomHelper.js';

export interface JournalViewState {
  currentUser: UserDTO;
  activeCampaign: CampaignDTO | null;
  sessions: SessionDTO[];
  characters: CharacterDTO[];
}

/**
 * View de Diário da Campanha: crônica cronológica das sessões,
 * marcos de XP, antecedentes dos personagens e anotações de enredo.
 */
export class JournalView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-journal');
  private readonly onNavigate?: (viewKey: string) => void;

  private searchTerm = '';
  private ascendingOrder = false;
  private lastState: JournalViewState | null = null;

  constructor(onNavigate?: (viewKey: string) => void) {
    this.onNavigate = onNavigate;
  }

  public render(state: JournalViewState): void {
    this.lastState = state;
    DomHelper.clear(this.container);

    const actions: HTMLElement[] = [];
    if (this.onNavigate && state.currentUser.role === 'DM') {
      const addSessionBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Registrar Sessão']
      });
      addSessionBtn.addEventListener('click', () => this.onNavigate?.('sessions'));
      actions.push(addSessionBtn);
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Diário da Campanha',
        state.activeCampaign
          ? `Crônica de ${state.activeCampaign.name} • Memórias das sessões, marcos de XP e notas de mesa.`
          : 'Selecione uma campanha para consultar o diário de aventuras.',
        'bi-book-half',
        actions
      )
    );

    if (!state.activeCampaign) {
      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-journal-x',
          'Nenhuma campanha selecionada',
          'Selecione uma campanha na barra lateral para abrir a crônica de aventuras.'
        )
      );
      return;
    }

    const completedSessions = state.sessions.filter((s) => s.status === 'CONCLUIDA');
    const scheduledSessions = state.sessions
      .filter((s) => s.status === 'AGENDADA')
      .sort((a, b) => Date.parse(a.sessionDate) - Date.parse(b.sessionDate));

    const grid = DomHelper.createElement('div', { className: 'row g-4' });
    const mainCol = DomHelper.createElement('div', { className: 'col-12 col-xl-8 vstack gap-3' });
    const sideCol = DomHelper.createElement('div', { className: 'col-12 col-xl-4 vstack gap-3' });

    mainCol.appendChild(this.buildControlsBar());
    if (scheduledSessions.length > 0) {
      mainCol.appendChild(this.buildScheduledNotice(scheduledSessions));
    }
    mainCol.appendChild(this.buildChronicleTimeline(completedSessions));

    sideCol.appendChild(this.buildLoreSummaryCard(state.activeCampaign));
    if (state.currentUser.role === 'DM') {
      sideCol.appendChild(this.buildDmPlotNotesCard(state.activeCampaign.id, state.currentUser.id));
    }
    sideCol.appendChild(this.buildCharacterNotesCard(state.characters));

    grid.append(mainCol, sideCol);
    this.container.appendChild(grid);
  }

  private buildControlsBar(): HTMLElement {
    const bar = DomHelper.createElement('div', {
      className: 'vtt-card p-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2'
    });

    const searchIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'search', placeholder: 'Buscar acontecimentos no diário...' }
    });
    searchIn.style.maxWidth = '320px';
    searchIn.value = this.searchTerm;

    searchIn.addEventListener('input', () => {
      this.searchTerm = searchIn.value;
      const host = this.container.querySelector('#journal-timeline-host');
      if (host && this.lastState) {
        const completed = this.lastState.sessions.filter((s) => s.status === 'CONCLUIDA');
        host.replaceWith(this.buildChronicleTimeline(completed));
      }
    });

    const sortBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      children: [
        DomHelper.icon(this.ascendingOrder ? 'bi-sort-numeric-down' : 'bi-sort-numeric-up', 'me-1'),
        this.ascendingOrder ? 'Ordem: 1ª → Última' : 'Ordem: Mais recente'
      ]
    });
    sortBtn.addEventListener('click', () => {
      this.ascendingOrder = !this.ascendingOrder;
      if (this.lastState) {
        this.render(this.lastState);
      }
    });

    bar.append(searchIn, sortBtn);
    return bar;
  }

  private buildScheduledNotice(scheduledSessions: SessionDTO[]): HTMLElement {
    const now = Date.now();
    const next =
      scheduledSessions.find((s) => Date.parse(s.sessionDate) >= now) ?? scheduledSessions[0];

    const notice = DomHelper.createElement('div', {
      className: 'vtt-subcard p-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2'
    });

    notice.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall vtt-muted d-flex align-items-center gap-2',
        children: [
          DomHelper.icon('bi-calendar-event', 'text-gold'),
          `${scheduledSessions.length} sessão(ões) futura(s) agendada(s) — próxima: Sessão #${next.sessionNumber} em ${DomHelper.formatDateTime(next.sessionDate)}.`
        ]
      })
    );

    if (this.onNavigate) {
      const btn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm xsmall py-0 px-2',
        attrs: { type: 'button' },
        text: 'Ver Agenda'
      });
      btn.addEventListener('click', () => this.onNavigate?.('sessions'));
      notice.appendChild(btn);
    }

    return notice;
  }

  private buildChronicleTimeline(sessions: SessionDTO[]): HTMLElement {
    const host = DomHelper.createElement('div', {
      className: 'vstack gap-3',
      attrs: { id: 'journal-timeline-host' }
    });

    const term = this.searchTerm.trim().toLowerCase();
    const filtered = sessions
      .filter((s) => {
        if (!term) {
          return true;
        }
        return (
          s.summary.toLowerCase().includes(term) ||
          `sessão ${s.sessionNumber}`.includes(term) ||
          `#${s.sessionNumber}`.includes(term)
        );
      })
      .sort((a, b) =>
        this.ascendingOrder
          ? a.sessionNumber - b.sessionNumber
          : b.sessionNumber - a.sessionNumber
      );

    if (filtered.length === 0) {
      host.appendChild(
        DomHelper.createEmptyState(
          'bi-journal',
          term ? 'Nenhum registro encontrado' : 'O diário ainda está em branco',
          term
            ? 'Nenhuma sessão corresponde à busca informada.'
            : 'Quando sessões forem registradas no módulo Sessões, seus resumos aparecerão aqui em formato de crônica.'
        )
      );
      return host;
    }

    for (const s of filtered) {
      const entry = DomHelper.createElement('article', { className: 'vtt-card p-3 p-md-4' });
      entry.appendChild(
        DomHelper.createElement('div', {
          className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 mb-3 border-bottom border-secondary-subtle',
          children: [
            DomHelper.createElement('div', {
              children: [
                DomHelper.createElement('h3', {
                  className: 'h6 vtt-title text-gold mb-0',
                  text: `Capítulo ${s.sessionNumber}`
                }),
                DomHelper.createElement('div', {
                  className: 'xsmall vtt-muted',
                  text: DomHelper.formatDateTime(s.sessionDate)
                })
              ]
            }),
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-gold',
              text: `+${s.xpDistributed} XP`
            })
          ]
        })
      );

      entry.appendChild(
        DomHelper.createElement('p', {
          className: 'small rpg-pre',
          text: s.summary || 'Sem anotações registradas para esta sessão.'
        })
      );

      if (s.nextSessionDate) {
        entry.appendChild(
          DomHelper.createElement('div', {
            className: 'xsmall vtt-muted mt-3 pt-2 border-top border-secondary-subtle',
            children: [
              DomHelper.icon('bi-calendar-event', 'me-1 text-gold'),
              `Gancho para próxima sessão: ${DomHelper.formatDateTime(s.nextSessionDate)}`
            ]
          })
        );
      }

      host.appendChild(entry);
    }

    return host;
  }

  private buildLoreSummaryCard(camp: CampaignDTO): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3' });
    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            children: [DomHelper.icon('bi-map', 'me-2'), 'Ambientação']
          })
        ]
      })
    );
    card.appendChild(
      DomHelper.createElement('p', {
        className: 'small rpg-pre vtt-muted',
        text: camp.description || 'Nenhuma ambientação descrita na campanha.'
      })
    );
    return card;
  }

  private buildDmPlotNotesCard(campaignId: number, userId: number): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3' });
    const storageKey = `vtt_journal_dm_c${campaignId}_u${userId}`;
    const statusLabel = DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'Local' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            children: [DomHelper.icon('bi-feather', 'me-2'), 'Notas de Enredo (DM)']
          }),
          statusLabel
        ]
      })
    );

    const area = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: {
        rows: '5',
        maxlength: '6000',
        placeholder: 'Segredos da campanha, facções, pistas e próximos encontros...'
      }
    });

    try {
      area.value = window.localStorage.getItem(storageKey) ?? '';
    } catch {
      area.value = '';
    }

    let timer: number | undefined;
    area.addEventListener('input', () => {
      statusLabel.textContent = 'Salvando...';
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        try {
          window.localStorage.setItem(storageKey, area.value);
          statusLabel.textContent = 'Salvo';
        } catch {
          statusLabel.textContent = 'Erro';
        }
      }, 350);
    });

    card.appendChild(area);
    return card;
  }

  private buildCharacterNotesCard(characters: CharacterDTO[]): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3' });
    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            children: [DomHelper.icon('bi-person-lines-fill', 'me-2'), 'Antecedentes do Grupo']
          })
        ]
      })
    );

    const withNotes = characters.filter((c) => c.notes.trim().length > 0);
    if (withNotes.length === 0) {
      card.appendChild(
        DomHelper.createElement('p', {
          className: 'xsmall vtt-muted mb-0',
          text: 'Nenhuma nota ou antecedente preenchido nas fichas.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const ch of withNotes) {
      list.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3',
          children: [
            DomHelper.createElement('div', {
              className: 'xsmall fw-semibold text-gold mb-1',
              text: `${ch.name} (${ch.characterClass})`
            }),
            DomHelper.createElement('div', {
              className: 'xsmall rpg-pre',
              text: ch.notes
            })
          ]
        })
      );
    }

    card.appendChild(list);
    return card;
  }
}
