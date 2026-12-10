import type {
  AudioChannel,
  CampaignAudioTrackDTO,
  FreesoundResultDTO,
  LocalAudioFileSelection,
  NotificationLogDTO,
  SessionDTO,
  SessionInput,
  SessionStatus,
  UserDTO,
  WhatsAppSendResult
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { AudioManager } from '../services/AudioManager.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface SessionViewState {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
  activeCampaignNextSession?: string | null;
}

/**
 * View de Sessões: agendamento/calendário da mesa (sessões futuras),
 * histórico cronológico (sessões concluídas), distribuição de XP e lembretes via WhatsApp.
 */
export class SessionView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-sessions');
  private readonly api: ApiClient;
  private readonly audioManager = AudioManager.getInstance();
  private readonly onSessionsUpdated: () => Promise<void>;

  private sessions: SessionDTO[] = [];
  private logs: NotificationLogDTO[] = [];
  private audioTracks: CampaignAudioTrackDTO[] = [];
  private pendingLocalFiles: LocalAudioFileSelection[] = [];
  private showFreesoundPanel = false;
  private freesoundQuery = '';
  private freesoundMaxDuration = 30;
  private freesoundResults: FreesoundResultDTO[] = [];
  private lastDispatchResults: WhatsAppSendResult[] = [];
  private editingSessionId: number | null = null;
  private showSessionForm = false;
  private formStatus: SessionStatus = 'CONCLUIDA';
  private completingScheduled = false;
  private lastState: SessionViewState | null = null;
  private activeSoundboardSection: HTMLElement | null = null;

  constructor(api: ApiClient, onSessionsUpdated: () => Promise<void>) {
    this.api = api;
    this.onSessionsUpdated = onSessionsUpdated;
    this.audioManager.onStateChange(() => {
      this.syncSoundboardActiveHighlights();
    });
  }

  public async render(state: SessionViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const isDm = state.currentUser.role === 'DM';
    const actions: HTMLElement[] = [];

    if (isDm && state.activeCampaignId) {
      const isScheduleCreateOpen =
        this.showSessionForm && this.editingSessionId === null && this.formStatus === 'AGENDADA';
      const isCompleteCreateOpen =
        this.showSessionForm && this.editingSessionId === null && this.formStatus === 'CONCLUIDA';

      const scheduleBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(isScheduleCreateOpen ? 'bi-x-lg' : 'bi-calendar-plus', 'me-1'),
          isScheduleCreateOpen ? 'Fechar Agendamento' : 'Agendar Sessão Futura'
        ]
      });
      scheduleBtn.addEventListener('click', () => {
        if (isScheduleCreateOpen) {
          this.showSessionForm = false;
        } else {
          this.editingSessionId = null;
          this.completingScheduled = false;
          this.formStatus = 'AGENDADA';
          this.showSessionForm = true;
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });

      const registerBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(isCompleteCreateOpen ? 'bi-x-lg' : 'bi-plus-lg', 'me-1'),
          isCompleteCreateOpen ? 'Fechar Registro' : 'Registrar Sessão Realizada'
        ]
      });
      registerBtn.addEventListener('click', () => {
        if (isCompleteCreateOpen) {
          this.showSessionForm = false;
        } else {
          this.editingSessionId = null;
          this.completingScheduled = false;
          this.formStatus = 'CONCLUIDA';
          this.showSessionForm = true;
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });

      actions.push(scheduleBtn, registerBtn);
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Sessões & Agenda da Mesa',
        state.activeCampaignId
          ? `Mesa ativa: ${state.activeCampaignName} • Agendamentos futuros, histórico concluído, XP e lembretes.`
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
      [this.sessions, this.logs, this.audioTracks] = await Promise.all([
        this.api.listSessionsByCampaign(state.activeCampaignId),
        this.api.listWhatsAppLogs(state.activeCampaignId),
        this.api.listAudioTracksByCampaign(state.activeCampaignId).catch(() => [] as CampaignAudioTrackDTO[])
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

    const scheduledSessions = this.getScheduledSessions();
    const completedSessions = this.getCompletedSessions();

    this.container.appendChild(
      this.buildScheduleSummaryRow(state, scheduledSessions, completedSessions)
    );

    if (isDm && (this.showSessionForm || this.editingSessionId !== null)) {
      this.container.appendChild(this.buildSessionFormCard(state));
    }

    const row = DomHelper.createElement('div', { className: 'row g-4 mt-1' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    leftCol.appendChild(
      this.buildScheduledSessionsCard(scheduledSessions, isDm, state.activeCampaignId)
    );
    leftCol.appendChild(
      this.buildSessionHistoryCard(completedSessions, isDm, state.activeCampaignId)
    );

    const soundboardCard = this.buildSoundboardCard(isDm, state.activeCampaignId);
    this.activeSoundboardSection = soundboardCard;
    rightCol.appendChild(soundboardCard);

    if (isDm) {
      rightCol.appendChild(this.buildWhatsAppDispatchCard(state.activeCampaignId));
    }
    rightCol.appendChild(this.buildNotificationLogsCard());

    row.append(leftCol, rightCol);
    this.container.appendChild(row);
    this.syncSoundboardActiveHighlights();
  }

  private getScheduledSessions(): SessionDTO[] {
    return this.sessions
      .filter((s) => s.status === 'AGENDADA')
      .sort((a, b) => Date.parse(a.sessionDate) - Date.parse(b.sessionDate) || a.sessionNumber - b.sessionNumber);
  }

  private getCompletedSessions(): SessionDTO[] {
    return this.sessions
      .filter((s) => s.status === 'CONCLUIDA')
      .sort((a, b) => b.sessionNumber - a.sessionNumber);
  }

  private buildScheduleSummaryRow(
    state: SessionViewState,
    scheduledSessions: SessionDTO[],
    completedSessions: SessionDTO[]
  ): HTMLElement {
    const now = Date.now();
    const nextScheduled =
      scheduledSessions.find((s) => Date.parse(s.sessionDate) >= now) ?? scheduledSessions[0] ?? null;
    const latestCompleted = completedSessions[0] ?? null;
    const totalXp = completedSessions.reduce((sum, s) => sum + s.xpDistributed, 0);
    const nextDate =
      nextScheduled?.sessionDate ??
      state.activeCampaignNextSession ??
      latestCompleted?.nextSessionDate ??
      null;

    const row = DomHelper.createElement('div', { className: 'row g-3 mb-4' });
    const tiles: Array<[string, string, string, string]> = [
      [
        'Próxima Sessão',
        DomHelper.formatDateTime(nextDate),
        'bi-calendar-check-fill',
        nextScheduled
          ? `Sessão #${nextScheduled.sessionNumber} agendada (${scheduledSessions.length} no total)`
          : nextDate
            ? 'Agendamento definido na campanha'
            : 'Use "Agendar Sessão Futura" para marcar'
      ],
      [
        'Sessões Realizadas',
        String(completedSessions.length),
        'bi-journal-check',
        `${scheduledSessions.length} agendada(s)${
          latestCompleted ? ` • Última: #${latestCompleted.sessionNumber}` : ''
        }`
      ],
      [
        'XP Distribuído',
        `${totalXp.toLocaleString('pt-BR')} XP`,
        'bi-award-fill',
        'Acumulado das sessões concluídas'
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

    const initialStatus: SessionStatus = this.completingScheduled
      ? 'CONCLUIDA'
      : editing?.status ?? this.formStatus;

    const nextNumber =
      editing?.sessionNumber ??
      (this.sessions.length > 0 ? Math.max(...this.sessions.map((s) => s.sessionNumber)) + 1 : 1);

    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 mb-4' });
    const formTitle = DomHelper.createElement('h3', {
      className: 'h6 vtt-title text-gold mb-0',
      text: this.completingScheduled && editing
        ? `Concluir Sessão #${editing.sessionNumber}`
        : editing
          ? `Editar Sessão #${editing.sessionNumber}`
          : initialStatus === 'AGENDADA'
            ? 'Agendar Sessão Futura'
            : 'Registrar Sessão Realizada'
    });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [formTitle]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-3' });

    const statusSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['AGENDADA', 'Agendada (Sessão Futura)'],
      ['CONCLUIDA', 'Concluída (Sessão Realizada)']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if (val === initialStatus) {
        opt.selected = true;
      }
      statusSelect.appendChild(opt);
    }

    const numIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '1', max: '9999', required: 'true' }
    });
    numIn.value = String(nextNumber);

    const dateIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'datetime-local', required: 'true' }
    });
    const defaultScheduledIso = new Date(Date.now() + 86_400_000).toISOString();
    dateIn.value = editing
      ? DomHelper.toDateTimeLocalValue(editing.sessionDate)
      : DomHelper.toDateTimeLocalValue(
          initialStatus === 'AGENDADA' ? defaultScheduledIso : new Date().toISOString()
        );

    const xpIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', max: '1000000', required: 'true' }
    });
    xpIn.value = String(
      editing ? editing.xpDistributed : initialStatus === 'AGENDADA' ? 0 : 300
    );

    const nextDateIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'datetime-local' }
    });
    nextDateIn.value = DomHelper.toDateTimeLocalValue(editing?.nextSessionDate);

    const summaryIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: {
        rows: '3',
        maxlength: '5000'
      }
    });
    summaryIn.value = editing?.summary ?? '';

    const applyXpCheck = DomHelper.createElement('input', {
      className: 'form-check-input',
      attrs: { type: 'checkbox', id: 'apply-xp-check' }
    });
    const canApplyXpOnSave = !editing || editing.status === 'AGENDADA';
    applyXpCheck.checked = canApplyXpOnSave && initialStatus === 'CONCLUIDA';

    const summaryCol = this.field('Resumo dos Acontecimentos', summaryIn, 'col-12');
    const summaryLabel = summaryCol.querySelector('label');

    const applyXpCol = DomHelper.createElement('div', { className: 'col-12' });
    const checkWrap = DomHelper.createElement('div', {
      className: 'form-check small',
      children: [
        applyXpCheck,
        DomHelper.createElement('label', {
          className: 'form-check-label',
          attrs: { for: 'apply-xp-check' },
          text: 'Somar este XP automaticamente em todos os personagens da campanha ao concluir'
        })
      ]
    });
    applyXpCol.appendChild(checkWrap);

    const submitBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm',
      attrs: { type: 'submit' },
      text: 'Salvar Sessão'
    });

    const syncModeUi = (status: SessionStatus): void => {
      const isScheduled = status === 'AGENDADA';
      summaryIn.required = !isScheduled;
      if (summaryLabel) {
        summaryLabel.textContent = isScheduled
          ? 'Pauta / Notas da Sessão Futura (Opcional)'
          : 'Resumo dos Acontecimentos';
      }
      summaryIn.placeholder = isScheduled
        ? 'Opcional: pauta, gancho inicial ou lembretes para a sessão agendada...'
        : 'Resumo dos acontecimentos, combates, tesouros e ganchos...';

      const showXpCheckbox = !isScheduled && canApplyXpOnSave;
      applyXpCol.classList.toggle('d-none', !showXpCheckbox);
      if (isScheduled) {
        applyXpCheck.checked = false;
      }

      if (this.completingScheduled && editing && !isScheduled) {
        submitBtn.textContent = 'Concluir Sessão e Salvar';
      } else if (editing) {
        submitBtn.textContent = 'Salvar Alterações';
      } else {
        submitBtn.textContent = isScheduled ? 'Agendar Sessão' : 'Registrar Sessão';
      }
    };

    syncModeUi(initialStatus);
    statusSelect.addEventListener('change', () => {
      syncModeUi(statusSelect.value as SessionStatus);
    });

    form.append(
      this.field('Status da Sessão', statusSelect, 'col-12 col-md-4'),
      this.field('Nº Sessão', numIn, 'col-4 col-md-2'),
      this.field('Data da Sessão', dateIn, 'col-8 col-md-6'),
      this.field('XP Distribuído', xpIn, 'col-12 col-md-4'),
      this.field('Próxima Sessão (Opcional)', nextDateIn, 'col-12 col-md-8'),
      summaryCol
    );

    if (canApplyXpOnSave) {
      form.appendChild(applyXpCol);
    }

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2' });
    btns.appendChild(submitBtn);

    const cancel = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancel.addEventListener('click', () => {
      this.editingSessionId = null;
      this.completingScheduled = false;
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
      const selectedStatus = statusSelect.value as SessionStatus;
      const input: SessionInput = {
        campaignId: state.activeCampaignId,
        sessionNumber: Number(numIn.value),
        status: selectedStatus,
        sessionDate: new Date(dateIn.value).toISOString(),
        summary: summaryIn.value,
        xpDistributed: Number(xpIn.value),
        nextSessionDate: nextDateIn.value ? new Date(nextDateIn.value).toISOString() : null,
        applyXpToCharacters:
          selectedStatus === 'CONCLUIDA' && canApplyXpOnSave && applyXpCheck.checked
      };
      void this.handleSaveSession(input);
    });

    card.appendChild(form);
    return card;
  }

  private buildScheduledSessionsCard(
    scheduledSessions: SessionDTO[],
    isDm: boolean,
    campaignId: number
  ): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-calendar-event-fill'), 'Sessões Agendadas (Futuras)']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-info',
            text: `${scheduledSessions.length} agendada(s)`
          })
        ]
      })
    );

    if (scheduledSessions.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-calendar2',
          'Nenhuma sessão futura agendada',
          isDm
            ? 'Use "Agendar Sessão Futura" acima para marcar próximas partidas sem precisar preencher resumo ou XP antecipado.'
            : 'O Mestre ainda não agendou uma próxima sessão futura.'
        )
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const session of scheduledSessions) {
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
                text: `Agendada para ${DomHelper.formatDateTime(session.sessionDate)}`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'd-flex flex-wrap gap-1',
            children: [
              DomHelper.createElement('span', {
                className: DomHelper.getStatusBadgeClass(session.status),
                text: session.status
              }),
              session.xpDistributed > 0
                ? DomHelper.createElement('span', {
                    className: 'vtt-badge vtt-badge-neutral',
                    text: `XP previsto: ${session.xpDistributed}`
                  })
                : null,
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

      const pauta = DomHelper.createElement('p', {
        className: `small rpg-pre mb-2 ${session.summary ? '' : 'vtt-muted'}`,
        text: session.summary || 'Sem pauta ou observações definidas para esta sessão futura.'
      });

      item.append(top, pauta);

      if (isDm) {
        const acts = DomHelper.createElement('div', {
          className: 'd-flex flex-wrap gap-2 mt-2 pt-2 border-top border-secondary-subtle'
        });

        const completeBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-gold btn-sm',
          attrs: { type: 'button', title: 'Concluir sessão, registrar resumo e distribuir XP' },
          children: [DomHelper.icon('bi-check2-circle', 'me-1'), 'Concluir Sessão']
        });
        completeBtn.addEventListener('click', () => {
          this.editingSessionId = session.id;
          this.formStatus = 'CONCLUIDA';
          this.completingScheduled = true;
          this.showSessionForm = true;
          if (this.lastState) {
            void this.render(this.lastState);
          }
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
          attrs: { type: 'button', title: 'Editar agendamento' },
          children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
        });
        editBtn.addEventListener('click', () => {
          this.editingSessionId = session.id;
          this.formStatus = 'AGENDADA';
          this.completingScheduled = false;
          this.showSessionForm = true;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button', title: 'Excluir agendamento' },
          children: [DomHelper.icon('bi-trash')]
        });
        delBtn.addEventListener('click', () => void this.handleDeleteSession(session));

        acts.append(completeBtn, remindBtn, editBtn, delBtn);
        item.appendChild(acts);
      }

      list.appendChild(item);
    }

    card.appendChild(list);
    return card;
  }

  private buildSessionHistoryCard(
    completedSessions: SessionDTO[],
    isDm: boolean,
    campaignId: number
  ): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-clock-history'), 'Histórico de Sessões Realizadas']
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: `${completedSessions.length} registro(s)`
          })
        ]
      })
    );

    if (completedSessions.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-journal-plus',
          'Nenhuma sessão realizada ainda',
          isDm
            ? 'Clique em "Registrar Sessão Realizada" ou conclua uma sessão agendada para documentar a partida e distribuir XP.'
            : 'O Mestre ainda não registrou sessões concluídas para esta campanha.'
        )
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });

    for (const session of completedSessions) {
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
          this.formStatus = session.status;
          this.completingScheduled = false;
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
      const summaryText = this.buildDispatchSummaryText(this.lastDispatchResults);
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 mt-3 xsmall fw-semibold text-gold',
          text: summaryText
        })
      );

      const resultsBox = DomHelper.createElement('div', { className: 'vstack gap-2 mt-2' });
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
                DomHelper.createElement('div', { className: 'xsmall vtt-muted vtt-wrap-text', text: res.detail })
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

        const manualUrl = res.fallbackUrl || res.waMeUrl;
        if (res.status !== 'SENT' && manualUrl) {
          const openBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm',
            attrs: { type: 'button', title: 'Abrir link manual wa.me no WhatsApp' },
            children: [DomHelper.icon('bi-box-arrow-up-right')]
          });
          openBtn.addEventListener('click', () => void this.handleOpenWaMe(manualUrl));
          row.lastElementChild?.appendChild(openBtn);
        }

        resultsBox.appendChild(row);
      }
      card.appendChild(resultsBox);
    }

    return card;
  }

  private buildSoundboardCard(isDm: boolean, campaignId: number): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });
    const headerActions: HTMLElement[] = [];

    if (isDm) {
      const localBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-folder-plus', 'me-1'), 'Áudio Local']
      });
      localBtn.addEventListener('click', () => void this.handleSelectLocalAudioFiles());

      const freesoundBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${this.showFreesoundPanel ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-search', 'me-1'), 'Freesound SFX']
      });
      freesoundBtn.addEventListener('click', () => {
        this.showFreesoundPanel = !this.showFreesoundPanel;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });

      headerActions.push(localBtn, freesoundBtn);
    } else {
      headerActions.push(
        DomHelper.createElement('span', {
          className: 'vtt-badge vtt-badge-neutral',
          text: 'Somente leitura'
        })
      );
    }

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header flex-wrap',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-soundwave'), 'Soundboard da Campanha']
          }),
          DomHelper.createElement('div', {
            className: 'd-flex align-items-center gap-2 flex-wrap',
            children: headerActions
          })
        ]
      })
    );

    if (isDm && this.pendingLocalFiles.length > 0) {
      card.appendChild(this.buildPendingLocalImportForm(campaignId));
    }

    if (isDm && this.showFreesoundPanel) {
      card.appendChild(this.buildFreesoundSearchPanel(campaignId));
    }

    const playback = this.audioManager.getState();
    const activeBanner = DomHelper.createElement('div', {
      className: 'vtt-subcard p-2 px-3 mb-3 d-flex align-items-center justify-content-between gap-2 flex-wrap',
      attrs: { 'data-soundboard-status': 'true' }
    });
    const statusText = DomHelper.createElement('span', {
      className: 'xsmall vtt-muted text-truncate',
      attrs: { 'data-soundboard-status-text': 'true' },
      text: this.formatActiveAudioSummary(playback)
    });
    activeBanner.appendChild(statusText);
    card.appendChild(activeBanner);

    if (this.audioTracks.length === 0) {
      card.appendChild(
        DomHelper.createElement('p', {
          className: 'small vtt-muted mb-0',
          text: isDm
            ? 'Nenhuma faixa salva no Soundboard. Importe áudios locais ou busque efeitos SFX no Freesound.'
            : 'Nenhuma trilha ou efeito sonoro cadastrado pelo Mestre nesta campanha.'
        })
      );
      return card;
    }

    const channelDefs: Array<{ key: AudioChannel; label: string; icon: string }> = [
      { key: 'bgm', label: 'Música de Cena (BGM)', icon: 'bi-music-note-list' },
      { key: 'ambience', label: 'Camadas de Ambiente', icon: 'bi-cloud-drizzle-fill' },
      { key: 'sfx', label: 'Efeitos Sonoros (SFX)', icon: 'bi-lightning-fill' }
    ];

    const groupsWrap = DomHelper.createElement('div', { className: 'vstack gap-3' });

    for (const ch of channelDefs) {
      const tracks = this.audioTracks.filter((t) => t.channel === ch.key);
      if (tracks.length === 0) {
        continue;
      }

      const group = DomHelper.createElement('div');
      const stopChannelBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall',
        attrs: { type: 'button', 'data-stop-channel': ch.key },
        children: [DomHelper.icon('bi-stop-fill', 'me-1'), 'Parar']
      });
      stopChannelBtn.addEventListener('click', () => {
        this.audioManager.stopChannel(ch.key);
      });

      group.appendChild(
        DomHelper.createElement('div', {
          className: 'd-flex align-items-center justify-content-between mb-2',
          children: [
            DomHelper.createElement('span', {
              className: 'xsmall fw-bold text-uppercase vtt-muted d-flex align-items-center gap-1',
              children: [DomHelper.icon(ch.icon, 'text-gold'), `${ch.label} (${tracks.length})`]
            }),
            stopChannelBtn
          ]
        })
      );

      const grid = DomHelper.createElement('div', { className: 'vtt-soundboard-grid' });
      for (const track of tracks) {
        grid.appendChild(this.buildSoundPad(track, isDm));
      }
      group.appendChild(grid);
      groupsWrap.appendChild(group);
    }

    card.appendChild(groupsWrap);
    return card;
  }

  private buildSoundPad(track: CampaignAudioTrackDTO, isDm: boolean): HTMLElement {
    const pad = DomHelper.createElement('div', {
      className: 'vtt-sound-pad',
      attrs: {
        'data-track-id': String(track.id),
        'data-track-channel': track.channel
      }
    });

    const triggerBtn = DomHelper.createElement('button', {
      className: 'vtt-sound-pad-trigger',
      attrs: {
        type: 'button',
        title: track.sourceType === 'freesound' ? 'Tocar faixa do Freesound' : 'Tocar arquivo local'
      },
      children: [
        DomHelper.createElement('div', {
          className: 'd-flex align-items-center gap-1 fw-semibold small text-truncate',
          children: [
            DomHelper.icon(
              track.channel === 'sfx' ? 'bi-play-circle-fill' : 'bi-disc-fill',
              'text-gold flex-shrink-0'
            ),
            DomHelper.createElement('span', { className: 'text-truncate', text: track.title })
          ]
        })
      ]
    });

    triggerBtn.addEventListener('click', () => {
      try {
        if (track.channel === 'bgm') {
          this.audioManager.playBgm(track.id, track.sourceUrl, track.defaultVolume, 1500, track.title);
        } else if (track.channel === 'ambience') {
          this.audioManager.playAmbience(
            track.id,
            track.sourceUrl,
            track.defaultVolume,
            800,
            track.title
          );
        } else {
          this.audioManager.playSfx(track.sourceUrl, track.defaultVolume);
        }
      } catch (error) {
        DomHelper.showToast(
          error instanceof Error ? error.message : 'Falha ao iniciar reprodução.',
          'danger'
        );
      }
    });

    const footer = DomHelper.createElement('div', {
      className: 'd-flex align-items-center justify-content-between gap-2'
    });
    const metaText =
      track.sourceType === 'freesound'
        ? track.authorName
          ? `CC • ${track.authorName}`
          : 'Freesound'
        : 'Arquivo Local';

    footer.appendChild(
      DomHelper.createElement('span', {
        className: 'xsmall vtt-muted text-truncate',
        attrs: { title: track.license ? `Licença: ${track.license}` : metaText },
        text: metaText
      })
    );

    if (isDm) {
      const delBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm py-0 px-1 xsmall flex-shrink-0',
        attrs: { type: 'button', title: 'Remover faixa do Soundboard' },
        children: [DomHelper.icon('bi-trash')]
      });
      delBtn.addEventListener('click', () => void this.handleDeleteAudioTrack(track));
      footer.appendChild(delBtn);
    }

    pad.append(triggerBtn, footer);
    return pad;
  }

  private buildPendingLocalImportForm(campaignId: number): HTMLElement {
    const box = DomHelper.createElement('div', { className: 'vtt-subcard p-3 mb-3' });
    box.appendChild(
      DomHelper.createElement('div', {
        className: 'd-flex align-items-center justify-content-between mb-2',
        children: [
          DomHelper.createElement('strong', {
            className: 'small text-gold',
            text: `Importar ${this.pendingLocalFiles.length} arquivo(s) local(is)`
          }),
          (() => {
            const closeBtn = DomHelper.createElement('button', {
              className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall',
              attrs: { type: 'button' },
              text: 'Cancelar'
            });
            closeBtn.addEventListener('click', () => {
              this.pendingLocalFiles = [];
              if (this.lastState) {
                void this.render(this.lastState);
              }
            });
            return closeBtn;
          })()
        ]
      })
    );

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    const rowsData: Array<{
      file: LocalAudioFileSelection;
      titleIn: HTMLInputElement;
      channelSelect: HTMLSelectElement;
      volIn: HTMLInputElement;
    }> = [];

    for (const file of this.pendingLocalFiles) {
      const titleIn = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: { type: 'text', maxlength: '150', required: 'true' }
      });
      titleIn.value = file.title;

      const channelSelect = DomHelper.createElement('select', {
        className: 'form-select form-select-sm'
      });
      for (const [val, label] of [
        ['bgm', 'BGM (Cena)'],
        ['ambience', 'Ambiente'],
        ['sfx', 'SFX']
      ] as const) {
        channelSelect.appendChild(DomHelper.createElement('option', { text: label, attrs: { value: val } }));
      }

      const volIn = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: { type: 'number', min: '0.1', max: '1', step: '0.1' }
      });
      volIn.value = '0.7';

      const row = DomHelper.createElement('div', { className: 'row g-2 align-items-center' });
      const titleCol = DomHelper.createElement('div', { className: 'col-12 col-sm-5' });
      titleCol.appendChild(titleIn);
      const chCol = DomHelper.createElement('div', { className: 'col-7 col-sm-4' });
      chCol.appendChild(channelSelect);
      const volCol = DomHelper.createElement('div', { className: 'col-5 col-sm-3' });
      volCol.appendChild(volIn);

      row.append(titleCol, chCol, volCol);
      list.appendChild(row);
      rowsData.push({ file, titleIn, channelSelect, volIn });
    }

    const saveAllBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm mt-2',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-check2-circle', 'me-1'), 'Salvar no Soundboard']
    });
    saveAllBtn.addEventListener('click', () => {
      void (async () => {
        try {
          saveAllBtn.disabled = true;
          for (const item of rowsData) {
            await this.api.createAudioTrack({
              campaignId,
              title: item.titleIn.value.trim() || item.file.title,
              channel: item.channelSelect.value as AudioChannel,
              sourceType: 'local',
              sourceUrl: item.file.filePath,
              defaultVolume: Number(item.volIn.value) || 0.7
            });
          }
          this.pendingLocalFiles = [];
          DomHelper.showToast('Faixas locais adicionadas ao Soundboard!', 'success');
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Erro ao salvar áudio local.',
            'danger'
          );
        } finally {
          saveAllBtn.disabled = false;
        }
      })();
    });

    box.append(list, saveAllBtn);
    return box;
  }

  private buildFreesoundSearchPanel(campaignId: number): HTMLElement {
    const panel = DomHelper.createElement('div', { className: 'vtt-subcard p-3 mb-3' });
    panel.appendChild(
      DomHelper.createElement('div', {
        className: 'd-flex align-items-center justify-content-between mb-2',
        children: [
          DomHelper.createElement('strong', {
            className: 'small text-gold',
            text: 'Buscar Efeitos Sonoros (Freesound API)'
          }),
          DomHelper.createElement('span', {
            className: 'xsmall vtt-muted',
            text: 'Atribuição CC automática'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2 mb-2' });
    const queryIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120', placeholder: 'Ex.: tavern, sword, rain, dragon...' }
    });
    queryIn.value = this.freesoundQuery;

    const durSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const sec of [10, 20, 30, 60, 120]) {
      const opt = DomHelper.createElement('option', {
        text: `Até ${sec}s`,
        attrs: { value: String(sec) }
      });
      if (sec === this.freesoundMaxDuration) {
        opt.selected = true;
      }
      durSelect.appendChild(opt);
    }

    const searchBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm w-100',
      attrs: { type: 'submit' },
      text: 'Buscar'
    });

    const qCol = DomHelper.createElement('div', { className: 'col-12 col-sm-6' });
    qCol.appendChild(queryIn);
    const dCol = DomHelper.createElement('div', { className: 'col-7 col-sm-3' });
    dCol.appendChild(durSelect);
    const bCol = DomHelper.createElement('div', { className: 'col-5 col-sm-3' });
    bCol.appendChild(searchBtn);
    form.append(qCol, dCol, bCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.freesoundQuery = queryIn.value.trim();
      this.freesoundMaxDuration = Number(durSelect.value) || 30;
      void (async () => {
        try {
          searchBtn.disabled = true;
          this.freesoundResults = await this.api.searchFreesound(
            this.freesoundQuery,
            this.freesoundMaxDuration,
            12
          );
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Erro ao consultar Freesound API.',
            'danger'
          );
        } finally {
          searchBtn.disabled = false;
        }
      })();
    });

    panel.appendChild(form);

    if (this.freesoundResults.length === 0) {
      panel.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: this.freesoundQuery
            ? 'Nenhum resultado encontrado para este termo/duração.'
            : 'Digite um termo em inglês (ex.: sword slash, campfire, thunder) para pré-ouvir e fixar.'
        })
      );
      return panel;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2 mt-2' });
    for (const item of this.freesoundResults) {
      const previewUrl = item.previewMp3 || item.previewOgg;
      const itemBox = DomHelper.createElement('div', {
        className: 'vtt-card p-2 px-3'
      });

      const titleRow = DomHelper.createElement('div', {
        className: 'd-flex align-items-center justify-content-between gap-2'
      });
      titleRow.append(
        DomHelper.createElement('strong', { className: 'small text-truncate', text: item.name }),
        DomHelper.createElement('span', {
          className: 'xsmall vtt-muted flex-shrink-0',
          text: `${item.duration.toFixed(1)}s`
        })
      );

      const metaRow = DomHelper.createElement('div', {
        className: 'xsmall vtt-muted text-truncate mb-2',
        text: `Autor: ${item.username} • Licença: ${item.license || 'Creative Commons'}`
      });

      const channelSelect = DomHelper.createElement('select', {
        className: 'form-select form-select-sm w-auto'
      });
      for (const [val, label] of [
        ['sfx', 'SFX'],
        ['ambience', 'Ambiente'],
        ['bgm', 'BGM']
      ] as const) {
        channelSelect.appendChild(DomHelper.createElement('option', { text: label, attrs: { value: val } }));
      }

      const previewBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-play-fill', 'me-1'), 'Ouvir Prévia']
      });
      previewBtn.disabled = !previewUrl;
      previewBtn.addEventListener('click', () => {
        if (previewUrl) {
          this.audioManager.playSfx(previewUrl, 0.8);
        }
      });

      const saveBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-pin-angle-fill', 'me-1'), 'Salvar no Soundboard']
      });
      saveBtn.disabled = !previewUrl;
      saveBtn.addEventListener('click', () => {
        if (!previewUrl) {
          return;
        }
        void (async () => {
          try {
            saveBtn.disabled = true;
            await this.api.createAudioTrack({
              campaignId,
              title: item.name.slice(0, 150),
              channel: channelSelect.value as AudioChannel,
              sourceType: 'freesound',
              sourceUrl: previewUrl,
              defaultVolume: 0.8,
              authorName: item.username,
              license: item.license
            });
            DomHelper.showToast(`"${item.name}" salvo no Soundboard!`, 'success');
            if (this.lastState) {
              await this.render(this.lastState);
            }
          } catch (error) {
            DomHelper.showToast(
              error instanceof Error ? error.message : 'Erro ao salvar faixa do Freesound.',
              'danger'
            );
            saveBtn.disabled = false;
          }
        })();
      });

      const actionsRow = DomHelper.createElement('div', {
        className: 'd-flex align-items-center gap-2 flex-wrap',
        children: [previewBtn, channelSelect, saveBtn]
      });

      itemBox.append(titleRow, metaRow, actionsRow);
      list.appendChild(itemBox);
    }

    panel.appendChild(list);
    return panel;
  }

  private syncSoundboardActiveHighlights(): void {
    if (!this.activeSoundboardSection || !this.activeSoundboardSection.isConnected) {
      return;
    }

    const playback = this.audioManager.getState();
    const statusText = this.activeSoundboardSection.querySelector<HTMLElement>(
      '[data-soundboard-status-text="true"]'
    );
    if (statusText) {
      statusText.textContent = this.formatActiveAudioSummary(playback);
    }

    const pads = this.activeSoundboardSection.querySelectorAll<HTMLElement>('[data-track-id]');
    pads.forEach((pad) => {
      const trackId = Number(pad.dataset.trackId);
      const ch = pad.dataset.trackChannel;
      const isActive =
        (ch === 'bgm' && playback.bgm.trackId === trackId) ||
        (ch === 'ambience' && playback.ambience.trackId === trackId);
      pad.classList.toggle('is-active', isActive);
    });
  }

  private formatActiveAudioSummary(state: ReturnType<AudioManager['getState']>): string {
    const parts: string[] = [];
    if (state.bgm.trackId !== null) {
      parts.push(`BGM: ${state.bgm.title}${state.bgm.paused ? ' (Pausado)' : ''}`);
    }
    if (state.ambience.trackId !== null) {
      parts.push(`Ambiente: ${state.ambience.title}${state.ambience.paused ? ' (Pausado)' : ''}`);
    }
    if (state.activeSfxCount > 0) {
      parts.push(`${state.activeSfxCount} SFX tocando`);
    }
    return parts.length > 0 ? parts.join(' • ') : 'Nenhum áudio em reprodução no momento.';
  }

  private async handleSelectLocalAudioFiles(): Promise<void> {
    try {
      const files = await this.api.selectLocalAudioFiles();
      if (files.length === 0) {
        return;
      }
      this.pendingLocalFiles = files;
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Erro ao selecionar arquivos locais.',
        'danger'
      );
    }
  }

  private async handleDeleteAudioTrack(track: CampaignAudioTrackDTO): Promise<void> {
    if (!window.confirm(`Remover "${track.title}" do Soundboard da campanha?`)) {
      return;
    }
    try {
      await this.api.deleteAudioTrack(track.id);
      const state = this.audioManager.getState();
      if (track.channel === 'bgm' && state.bgm.trackId === track.id) {
        this.audioManager.stopChannel('bgm');
      } else if (track.channel === 'ambience' && state.ambience.trackId === track.id) {
        this.audioManager.stopChannel('ambience');
      }
      DomHelper.showToast('Faixa removida do Soundboard.', 'info');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Erro ao remover faixa.',
        'danger'
      );
    }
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
      const wasCompleting = this.completingScheduled;
      if (this.editingSessionId !== null) {
        await this.api.updateSession(this.editingSessionId, input);
        this.editingSessionId = null;
        DomHelper.showToast(
          wasCompleting && input.status === 'CONCLUIDA'
            ? 'Sessão concluída e registrada no histórico!'
            : 'Sessão atualizada!',
          'success'
        );
      } else {
        await this.api.createSession(input);
        DomHelper.showToast(
          input.status === 'AGENDADA'
            ? 'Sessão futura agendada com sucesso!'
            : 'Sessão realizada registrada com sucesso!',
          'success'
        );
      }
      this.completingScheduled = false;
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
        this.completingScheduled = false;
        this.showSessionForm = false;
      }
      DomHelper.showToast('Sessão excluída.', 'info');
      await this.onSessionsUpdated();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir sessão.', 'danger');
    }
  }

  private buildDispatchSummaryText(results: WhatsAppSendResult[]): string {
    const sentCount = results.filter((r) => r.status === 'SENT').length;
    const manualCount = results.filter(
      (r) => r.status === 'FALLBACK' || r.status === 'LINK_GENERATED'
    ).length;
    const failedCount = results.filter((r) => r.status === 'FAILED').length;

    const parts: string[] = [];
    if (sentCount > 0) {
      parts.push(
        `${sentCount} ${sentCount === 1 ? 'enviado automaticamente' : 'enviados automaticamente'} via CallMeBot`
      );
    }
    if (manualCount > 0) {
      parts.push(
        `${manualCount} ${manualCount === 1 ? 'link manual gerado' : 'links manuais gerados'}`
      );
    }
    if (failedCount > 0) {
      parts.push(`${failedCount} ${failedCount === 1 ? 'falha' : 'falhas'}`);
    }

    return parts.join(', ') || 'Nenhum disparo processado.';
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
      this.logs = await this.api.listWhatsAppLogs(campaignId).catch(() => this.logs);
      const summary = this.buildDispatchSummaryText(this.lastDispatchResults);
      const hasFailure = this.lastDispatchResults.some((r) => r.status === 'FAILED');
      DomHelper.showToast(summary, hasFailure ? 'info' : 'success');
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
