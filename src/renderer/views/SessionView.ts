import type {
  NotificationLogDTO,
  SessionDTO,
  SessionInput,
  UserDTO,
  WhatsAppSendResult
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface SessionViewState {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
  activeCampaignNextSession?: string | null;
}

/**
 * View de Sessões: agendamento/calendário da mesa, histórico cronológico,
 * distribuição de XP e lembretes via WhatsApp (RF05, RF06 e RF10).
 */
export class SessionView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-sessions');
  private readonly api: ApiClient;
  private readonly onSessionsUpdated: () => Promise<void>;

  private sessions: SessionDTO[] = [];
  private logs: NotificationLogDTO[] = [];
  private lastDispatchResults: WhatsAppSendResult[] = [];
  private editingSessionId: number | null = null;
  private showSessionForm = false;
  private lastState: SessionViewState | null = null;

  constructor(api: ApiClient, onSessionsUpdated: () => Promise<void>) {
    this.api = api;
    this.onSessionsUpdated = onSessionsUpdated;
  }

  public async render(state: SessionViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const isDm = state.currentUser.role === 'DM';
    const actions: HTMLElement[] = [];

    if (isDm && state.activeCampaignId) {
      const toggleBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(this.showSessionForm ? 'bi-x-lg' : 'bi-plus-lg', 'me-1'),
          this.showSessionForm ? 'Fechar Formulário' : 'Registrar Sessão'
        ]
      });
      toggleBtn.addEventListener('click', () => {
        this.showSessionForm = !this.showSessionForm;
        if (!this.showSessionForm) {
          this.editingSessionId = null;
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      actions.push(toggleBtn);
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Sessões & Agenda da Mesa',
        state.activeCampaignId
          ? `Mesa ativa: ${state.activeCampaignName} • Calendário, histórico, XP e lembretes.`
          : 'Selecione uma campanha na barra lateral para acompanhar as sessões.',
        'bi-calendar2-week-fill',
        actions
      )
    );

    if (!state.activeCampaignId) {
      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-calendar-x',
          'Nenhuma campanha selecionada',
          'Selecione uma campanha na barra lateral para visualizar a agenda e histórico de sessões.'
        )
      );
      return;
    }

    try {
      [this.sessions, this.logs] = await Promise.all([
        this.api.listSessionsByCampaign(state.activeCampaignId),
        this.api.listWhatsAppLogs(state.activeCampaignId)
      ]);
    } catch (error) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar sessões.'
        })
      );
      return;
    }

    this.container.appendChild(this.buildScheduleSummaryRow(state));

    if (isDm && (this.showSessionForm || this.editingSessionId !== null)) {
      this.container.appendChild(this.buildSessionFormCard(state));
    }

    const row = DomHelper.createElement('div', { className: 'row g-4 mt-1' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    leftCol.appendChild(this.buildSessionHistoryCard(isDm, state.activeCampaignId));

    if (isDm) {
      rightCol.appendChild(this.buildWhatsAppDispatchCard(state.activeCampaignId));
    }
    rightCol.appendChild(this.buildNotificationLogsCard());

    row.append(leftCol, rightCol);
    this.container.appendChild(row);
  }

  private buildScheduleSummaryRow(state: SessionViewState): HTMLElement {
    const sorted = [...this.sessions].sort((a, b) => b.sessionNumber - a.sessionNumber);
    const latestSession = sorted[0] ?? null;
    const totalXp = this.sessions.reduce((sum, s) => sum + s.xpDistributed, 0);
    const nextDate = state.activeCampaignNextSession ?? latestSession?.nextSessionDate ?? null;

    const row = DomHelper.createElement('div', { className: 'row g-3 mb-4' });
    const tiles: Array<[string, string, string, string]> = [
      [
        'Próxima Sessão',
        DomHelper.formatDateTime(nextDate),
        'bi-calendar-check-fill',
        nextDate ? 'Agendamento ativo' : 'Defina ao registrar sessão ou em Configurações'
      ],
      [
        'Sessões Concluídas',
        String(this.sessions.length),
        'bi-journal-check',
        latestSession ? `Última: Sessão #${latestSession.sessionNumber}` : 'Nenhuma ainda'
      ],
      [
        'XP Distribuído',
        `${totalXp.toLocaleString('pt-BR')} XP`,
        'bi-award-fill',
        'Total acumulado na campanha'
      ]
    ];

    for (const [label, value, icon, hint] of tiles) {
      const col = DomHelper.createElement('div', { className: 'col-12 col-md-4' });
      col.appendChild(DomHelper.createStatTile(label, value, icon, hint));
      row.appendChild(col);
    }

    return row;
  }

  private buildSessionFormCard(state: SessionViewState): HTMLElement {
    const editing =
      this.editingSessionId !== null
        ? this.sessions.find((s) => s.id === this.editingSessionId) ?? null
        : null;

    const nextNumber =
      editing?.sessionNumber ??
      (this.sessions.length > 0 ? Math.max(...this.sessions.map((s) => s.sessionNumber)) + 1 : 1);

    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 mb-4' });
    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            text: editing ? `Editar Sessão #${editing.sessionNumber}` : 'Registrar Nova Sessão'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-3' });

    const numIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '1', max: '9999', required: 'true' }
    });
    numIn.value = String(nextNumber);

    const dateIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'datetime-local', required: 'true' }
    });
    dateIn.value = editing
      ? DomHelper.toDateTimeLocalValue(editing.sessionDate)
      : DomHelper.toDateTimeLocalValue(new Date().toISOString());

    const xpIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', max: '1000000', required: 'true' }
    });
    xpIn.value = String(editing?.xpDistributed ?? 300);

    const nextDateIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'datetime-local' }
    });
    nextDateIn.value = DomHelper.toDateTimeLocalValue(editing?.nextSessionDate);

    const summaryIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: {
        rows: '3',
        required: 'true',
        maxlength: '5000',
        placeholder: 'Resumo dos acontecimentos, combates, tesouros e ganchos...'
      }
    });
    summaryIn.value = editing?.summary ?? '';

    const applyXpCheck = DomHelper.createElement('input', {
      className: 'form-check-input',
      attrs: { type: 'checkbox', id: 'apply-xp-check' }
    });
    applyXpCheck.checked = !editing;

    form.append(
      this.field('Nº Sessão', numIn, 'col-4 col-md-2'),
      this.field('Data da Sessão', dateIn, 'col-8 col-md-4'),
      this.field('XP Distribuído', xpIn, 'col-12 col-md-2'),
      this.field('Próxima Sessão (Agendamento)', nextDateIn, 'col-12 col-md-4'),
      this.field('Resumo dos Acontecimentos', summaryIn, 'col-12')
    );

    if (!editing) {
      const checkCol = DomHelper.createElement('div', { className: 'col-12' });
      const checkWrap = DomHelper.createElement('div', {
        className: 'form-check small',
        children: [
          applyXpCheck,
          DomHelper.createElement('label', {
            className: 'form-check-label',
            attrs: { for: 'apply-xp-check' },
            text: 'Somar este XP automaticamente em todos os personagens da campanha'
          })
        ]
      });
      checkCol.appendChild(checkWrap);
      form.appendChild(checkCol);
    }

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Sessão' : 'Registrar Sessão'
      })
    );

    const cancel = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancel.addEventListener('click', () => {
      this.editingSessionId = null;
      this.showSessionForm = false;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });
    btns.appendChild(cancel);
    form.appendChild(btns);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!state.activeCampaignId) {
        return;
      }
      const input: SessionInput = {
        campaignId: state.activeCampaignId,
        sessionNumber: Number(numIn.value),
        sessionDate: new Date(dateIn.value).toISOString(),
        summary: summaryIn.value,
        xpDistributed: Number(xpIn.value),
        nextSessionDate: nextDateIn.value ? new Date(nextDateIn.value).toISOString() : null,
        applyXpToCharacters: !editing && applyXpCheck.checked
      };
      void this.handleSaveSession(input);
    });

    card.appendChild(form);
    return card;
  }

  private buildSessionHistoryCard(isDm: boolean, campaignId: number): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-clock-history'), 'Histórico de Sessões']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: `${this.sessions.length} registro(s)`
          })
        ]
      })
    );

    if (this.sessions.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-journal-plus',
          'Nenhuma sessão registrada ainda',
          isDm
            ? 'Clique em "Registrar Sessão" acima para documentar a primeira partida e distribuir XP.'
            : 'O Mestre ainda não registrou sessões para esta campanha.'
        )
      );
      return card;
    }

    const sorted = [...this.sessions].sort((a, b) => b.sessionNumber - a.sessionNumber);
    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });

    for (const session of sorted) {
      const item = DomHelper.createElement('article', { className: 'vtt-subcard p-3' });

      const top = DomHelper.createElement('div', {
        className: 'd-flex flex-wrap justify-content-between align-items-start gap-2 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', {
                className: 'fw-bold text-gold',
                text: `Sessão #${session.sessionNumber}`
              }),
              DomHelper.createElement('div', {
                className: 'xsmall vtt-muted',
                text: `Realizada em ${DomHelper.formatDateTime(session.sessionDate)}${
                  session.nextSessionDate
                    ? ` • Próxima: ${DomHelper.formatDateTime(session.nextSessionDate)}`
                    : ''
                }`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'd-flex flex-wrap gap-1',
            children: [
              DomHelper.createElement('span', {
                className: 'vtt-badge vtt-badge-gold',
                text: `+${session.xpDistributed} XP`
              }),
              session.reminderSent
                ? DomHelper.createElement('span', {
                    className: 'vtt-badge vtt-badge-success',
                    text: 'Lembrete enviado'
                  })
                : null
            ]
          })
        ]
      });

      const summary = DomHelper.createElement('p', {
        className: 'small rpg-pre mb-2',
        text: session.summary
      });

      item.append(top, summary);

      if (isDm) {
        const acts = DomHelper.createElement('div', {
          className: 'd-flex flex-wrap gap-2 mt-2 pt-2 border-top border-secondary-subtle'
        });

        const remindBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-gold-outline btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-whatsapp', 'me-1'), 'Notificar Jogadores']
        });
        remindBtn.addEventListener('click', () =>
          void this.handleSendReminder(campaignId, session.id)
        );

        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm',
          attrs: { type: 'button', title: 'Editar sessão' },
          children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
        });
        editBtn.addEventListener('click', () => {
          this.editingSessionId = session.id;
          this.showSessionForm = true;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button', title: 'Excluir sessão' },
          children: [DomHelper.icon('bi-trash')]
        });
        delBtn.addEventListener('click', () => void this.handleDeleteSession(session));

        acts.append(remindBtn, editBtn, delBtn);
        item.appendChild(acts);
      }

      list.appendChild(item);
    }

    card.appendChild(list);
    return card;
  }

  private buildWhatsAppDispatchCard(campaignId: number): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-whatsapp'), 'Lembretes de Sessão (WhatsApp)']
          })
        ]
      })
    );

    const customMsgIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm mb-2',
      attrs: {
        rows: '3',
        maxlength: '1500',
        placeholder: 'Deixe em branco para usar a mensagem padrão com a data da próxima sessão...'
      }
    });

    const sendBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm w-100',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-send', 'me-1'), 'Enviar Lembrete para o Grupo Ativo']
    });
    sendBtn.addEventListener('click', () =>
      void this.handleSendReminder(campaignId, null, customMsgIn.value)
    );

    card.append(customMsgIn, sendBtn);

    if (this.lastDispatchResults.length > 0) {
      const resultsBox = DomHelper.createElement('div', { className: 'vstack gap-2 mt-3' });
      for (const res of this.lastDispatchResults) {
        const row = DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 d-flex justify-content-between align-items-center gap-2',
          children: [
            DomHelper.createElement('div', {
              className: 'min-w-0',
              children: [
                DomHelper.createElement('div', {
                  className: 'small fw-semibold text-truncate',
                  text: `${res.playerName} (${res.phone})`
                }),
                DomHelper.createElement('div', { className: 'xsmall vtt-muted text-truncate', text: res.detail })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'd-flex align-items-center gap-1 flex-shrink-0',
              children: [
                DomHelper.createElement('span', {
                  className: DomHelper.getStatusBadgeClass(res.status),
                  text: res.status
                })
              ]
            })
          ]
        });

        if (res.waMeUrl) {
          const openBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm',
            attrs: { type: 'button', title: 'Abrir no WhatsApp' },
            children: [DomHelper.icon('bi-box-arrow-up-right')]
          });
          openBtn.addEventListener('click', () => void this.handleOpenWaMe(res.waMeUrl));
          row.lastElementChild?.appendChild(openBtn);
        }

        resultsBox.appendChild(row);
      }
      card.appendChild(resultsBox);
    }

    return card;
  }

  private buildNotificationLogsCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-card-checklist'), 'Histórico de Notificações']
          })
        ]
      })
    );

    if (this.logs.length === 0) {
      card.appendChild(
        DomHelper.createElement('p', {
          className: 'small vtt-muted mb-0',
          text: 'Nenhuma notificação registrada nesta campanha.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const log of this.logs.slice(0, 10)) {
      list.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3',
          children: [
            DomHelper.createElement('div', {
              className: 'd-flex justify-content-between align-items-center gap-2',
              children: [
                DomHelper.createElement('strong', {
                  className: 'small text-truncate',
                  text: log.playerName ?? log.recipientPhone
                }),
                DomHelper.createElement('span', {
                  className: DomHelper.getStatusBadgeClass(log.status),
                  text: log.status
                })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted text-truncate',
              text: `${DomHelper.formatDateTime(log.sentAt)} • ${log.responseInfo}`
            })
          ]
        })
      );
    }

    card.appendChild(list);
    return card;
  }

  private field(label: string, control: HTMLElement, colClass: string): HTMLElement {
    const col = DomHelper.createElement('div', { className: colClass });
    col.append(
      DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: label }),
      control
    );
    return col;
  }

  private async handleSaveSession(input: SessionInput): Promise<void> {
    try {
      if (this.editingSessionId !== null) {
        await this.api.updateSession(this.editingSessionId, input);
        this.editingSessionId = null;
        DomHelper.showToast('Sessão atualizada!', 'success');
      } else {
        await this.api.createSession(input);
        DomHelper.showToast('Sessão registrada com sucesso!', 'success');
      }
      this.showSessionForm = false;
      await this.onSessionsUpdated();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar sessão.', 'danger');
    }
  }

  private async handleDeleteSession(session: SessionDTO): Promise<void> {
    if (!window.confirm(`Excluir a Sessão #${session.sessionNumber}?`)) {
      return;
    }
    try {
      await this.api.deleteSession(session.id);
      if (this.editingSessionId === session.id) {
        this.editingSessionId = null;
        this.showSessionForm = false;
      }
      DomHelper.showToast('Sessão excluída.', 'info');
      await this.onSessionsUpdated();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir sessão.', 'danger');
    }
  }

  private async handleSendReminder(
    campaignId: number,
    sessionId: number | null,
    customMessage?: string
  ): Promise<void> {
    try {
      this.lastDispatchResults = await this.api.sendWhatsAppReminder({
        campaignId,
        sessionId,
        customMessage
      });
      DomHelper.showToast('Lembretes processados! Confira os links e status.', 'success');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao notificar.', 'danger');
    }
  }

  private async handleOpenWaMe(url: string): Promise<void> {
    try {
      await this.api.openExternalWhatsApp(url);
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao abrir WhatsApp.', 'danger');
    }
  }
}
