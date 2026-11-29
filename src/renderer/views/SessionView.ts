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
}

/**
 * View de Histórico de Sessões, Distribuição de XP e Lembretes WhatsApp (RF05, RF06 e RF10).
 */
export class SessionView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-sessions');
  private readonly api: ApiClient;
  private readonly onSessionsUpdated: () => Promise<void>;

  private sessions: SessionDTO[] = [];
  private logs: NotificationLogDTO[] = [];
  private lastDispatchResults: WhatsAppSendResult[] = [];
  private editingSessionId: number | null = null;
  private lastState: SessionViewState | null = null;

  constructor(api: ApiClient, onSessionsUpdated: () => Promise<void>) {
    this.api = api;
    this.onSessionsUpdated = onSessionsUpdated;
  }

  public async render(state: SessionViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const header = DomHelper.createElement('div', {
      className: 'mb-4',
      children: [
        DomHelper.createElement('h2', {
          className: 'h4 fw-bold text-gold mb-1',
          text: 'Sessões, XP & Lembretes WhatsApp'
        }),
        DomHelper.createElement('p', {
          className: 'text-secondary small mb-0',
          text: state.activeCampaignId
            ? `Campanha ativa: ${state.activeCampaignName}`
            : 'Selecione uma campanha na barra lateral para acompanhar o diário de sessões.'
        })
      ]
    });
    this.container.appendChild(header);

    if (!state.activeCampaignId) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-secondary small',
          text: 'Nenhuma campanha selecionada.'
        })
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
          className: 'alert alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar sessões.'
        })
      );
      return;
    }

    const isDm = state.currentUser.role === 'DM';
    const row = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    if (isDm) {
      leftCol.appendChild(this.buildSessionFormCard(state));
    }
    leftCol.appendChild(this.buildSessionHistoryCard(isDm, state.activeCampaignId));

    if (isDm) {
      rightCol.appendChild(this.buildWhatsAppDispatchCard(state.activeCampaignId));
    }
    rightCol.appendChild(this.buildNotificationLogsCard());

    row.append(leftCol, rightCol);
    this.container.appendChild(row);
  }

  private buildSessionFormCard(state: SessionViewState): HTMLElement {
    const editing =
      this.editingSessionId !== null
        ? this.sessions.find((s) => s.id === this.editingSessionId) ?? null
        : null;

    const nextNumber =
      editing?.sessionNumber ??
      (this.sessions.length > 0 ? Math.max(...this.sessions.map((s) => s.sessionNumber)) + 1 : 1);

    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        text: editing ? `Editar Sessão #${editing.sessionNumber}` : 'Registrar Nova Sessão'
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2' });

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
        placeholder: 'Resumo dos acontecimentos, combates e ganchos...'
      }
    });
    summaryIn.value = editing?.summary ?? '';

    const applyXpCheck = DomHelper.createElement('input', {
      className: 'form-check-input',
      attrs: { type: 'checkbox', id: 'apply-xp-check' }
    });
    applyXpCheck.checked = !editing;

    form.append(
      this.field('Nº Sessão', numIn, 'col-4 col-md-3'),
      this.field('Data da Sessão', dateIn, 'col-8 col-md-5'),
      this.field('XP Distribuído', xpIn, 'col-12 col-md-4'),
      this.field('Próxima Sessão (Opcional)', nextDateIn, 'col-12'),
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

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2 mt-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-warning btn-sm fw-semibold',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Sessão' : 'Registrar Sessão'
      })
    );
    if (editing) {
      const cancel = DomHelper.createElement('button', {
        className: 'btn btn-outline-secondary btn-sm',
        attrs: { type: 'button' },
        text: 'Cancelar'
      });
      cancel.addEventListener('click', () => {
        this.editingSessionId = null;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      btns.appendChild(cancel);
    }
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

    body.appendChild(form);
    card.appendChild(body);
    return card;
  }

  private buildSessionHistoryCard(isDm: boolean, campaignId: number): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-clock-history', 'me-2 text-warning'), 'Histórico de Sessões']
      })
    );

    if (this.sessions.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-secondary mb-0 small',
          text: 'Nenhuma sessão registrada para esta campanha.'
        })
      );
      card.appendChild(body);
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const session of this.sessions) {
      const item = DomHelper.createElement('div', { className: 'p-3 rpg-subcard' });

      const top = DomHelper.createElement('div', {
        className: 'd-flex flex-wrap justify-content-between align-items-start gap-2 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', {
                className: 'fw-bold text-light',
                text: `Sessão #${session.sessionNumber}`
              }),
              DomHelper.createElement('div', {
                className: 'small text-secondary',
                text: `Realizada em ${DomHelper.formatDateTime(session.sessionDate)}${
                  session.nextSessionDate
                    ? ` • Próx.: ${DomHelper.formatDateTime(session.nextSessionDate)}`
                    : ''
                }`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'd-flex gap-1',
            children: [
              DomHelper.createElement('span', {
                className: 'badge text-bg-warning',
                text: `+${session.xpDistributed} XP`
              }),
              session.reminderSent
                ? DomHelper.createElement('span', {
                    className: 'badge text-bg-success',
                    text: 'Lembrete enviado'
                  })
                : null
            ]
          })
        ]
      });

      const summary = DomHelper.createElement('p', {
        className: 'small text-light rpg-pre mb-2',
        text: session.summary
      });

      item.append(top, summary);

      if (isDm) {
        const acts = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2 mt-2' });
        const remindBtn = DomHelper.createElement('button', {
          className: 'btn btn-outline-success btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-whatsapp', 'me-1'), 'Notificar Jogadores']
        });
        remindBtn.addEventListener('click', () =>
          void this.handleSendReminder(campaignId, session.id)
        );

        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-outline-light btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-pencil')]
        });
        editBtn.addEventListener('click', () => {
          this.editingSessionId = session.id;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-outline-danger btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-trash')]
        });
        delBtn.addEventListener('click', () => void this.handleDeleteSession(session));

        acts.append(remindBtn, editBtn, delBtn);
        item.appendChild(acts);
      }

      list.appendChild(item);
    }

    body.appendChild(list);
    card.appendChild(body);
    return card;
  }

  private buildWhatsAppDispatchCard(campaignId: number): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-whatsapp', 'me-2 text-success'), 'Disparo Rápido WhatsApp']
      })
    );

    const customMsgIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm mb-2',
      attrs: {
        rows: '3',
        maxlength: '1500',
        placeholder: 'Deixe em branco para usar a mensagem padrão com data da próxima sessão...'
      }
    });

    const sendBtn = DomHelper.createElement('button', {
      className: 'btn btn-success btn-sm w-100 fw-semibold',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-send', 'me-1'), 'Enviar Lembrete para o Grupo Ativo']
    });
    sendBtn.addEventListener('click', () =>
      void this.handleSendReminder(campaignId, null, customMsgIn.value)
    );

    body.append(customMsgIn, sendBtn);

    if (this.lastDispatchResults.length > 0) {
      const resultsBox = DomHelper.createElement('div', { className: 'vstack gap-2 mt-3' });
      for (const res of this.lastDispatchResults) {
        const badgeClass =
          res.status === 'SENT'
            ? 'text-bg-success'
            : res.status === 'LINK_GENERATED'
              ? 'text-bg-info'
              : 'text-bg-danger';

        const row = DomHelper.createElement('div', {
          className: 'p-2 rpg-subcard d-flex justify-content-between align-items-center gap-2',
          children: [
            DomHelper.createElement('div', {
              className: 'small',
              children: [
                DomHelper.createElement('div', {
                  className: 'fw-semibold',
                  text: `${res.playerName} (${res.phone})`
                }),
                DomHelper.createElement('div', { className: 'text-secondary', text: res.detail })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'd-flex align-items-center gap-1',
              children: [
                DomHelper.createElement('span', { className: `badge ${badgeClass}`, text: res.status })
              ]
            })
          ]
        });

        if (res.waMeUrl) {
          const openBtn = DomHelper.createElement('button', {
            className: 'btn btn-outline-success btn-sm',
            attrs: { type: 'button', title: 'Abrir no WhatsApp' },
            children: [DomHelper.icon('bi-box-arrow-up-right')]
          });
          openBtn.addEventListener('click', () => void this.handleOpenWaMe(res.waMeUrl));
          row.lastElementChild?.appendChild(openBtn);
        }

        resultsBox.appendChild(row);
      }
      body.appendChild(resultsBox);
    }

    card.appendChild(body);
    return card;
  }

  private buildNotificationLogsCard(): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-card-checklist', 'me-2 text-warning'), 'Histórico de Notificações']
      })
    );

    if (this.logs.length === 0) {
      body.appendChild(
        DomHelper.createElement('p', {
          className: 'small text-secondary mb-0',
          text: 'Nenhuma notificação registrada nesta campanha.'
        })
      );
      card.appendChild(body);
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const log of this.logs.slice(0, 12)) {
      list.appendChild(
        DomHelper.createElement('div', {
          className: 'p-2 rpg-subcard small',
          children: [
            DomHelper.createElement('div', {
              className: 'd-flex justify-content-between',
              children: [
                DomHelper.createElement('strong', {
                  text: `${log.playerName ?? log.recipientPhone}`
                }),
                DomHelper.createElement('span', {
                  className: 'badge text-bg-secondary',
                  text: log.status
                })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'text-secondary',
              text: `${DomHelper.formatDateTime(log.sentAt)} • ${log.responseInfo}`
            })
          ]
        })
      );
    }

    body.appendChild(list);
    card.appendChild(body);
    return card;
  }

  private field(label: string, control: HTMLElement, colClass: string): HTMLElement {
    const col = DomHelper.createElement('div', { className: colClass });
    col.append(
      DomHelper.createElement('label', { className: 'form-label small mb-1', text: label }),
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
