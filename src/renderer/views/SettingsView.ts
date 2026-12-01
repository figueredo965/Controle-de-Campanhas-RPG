import type {
  CampaignDTO,
  CampaignInput,
  CampaignStatus,
  UserDTO,
  WhatsAppConfig,
  WhatsAppProvider
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface LayoutPreferences {
  defaultLeftCollapsed: boolean;
  defaultRightCollapsed: boolean;
}

export interface SettingsViewState {
  currentUser: UserDTO;
  campaigns: CampaignDTO[];
  activeCampaignId: number | null;
  layoutPreferences: LayoutPreferences;
}

export interface SettingsViewCallbacks {
  onSelectCampaign: (campaignId: number) => Promise<void>;
  onDataChanged: () => Promise<void>;
  onLayoutPreferencesChanged: (prefs: LayoutPreferences) => void;
}

/**
 * View de Configurações:
 * - Para DM: CRUD completo de campanhas + configuração de provedor WhatsApp em sessão.
 * - Para DM e PLAYER: dados da conta autenticada + preferências locais dos painéis laterais.
 */
export class SettingsView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-settings');
  private readonly api: ApiClient;
  private readonly callbacks: SettingsViewCallbacks;

  private editingCampaignId: number | null = null;
  private showCampaignForm = false;
  private whatsappConfig: WhatsAppConfig | null = null;
  private lastState: SettingsViewState | null = null;

  constructor(api: ApiClient, callbacks: SettingsViewCallbacks) {
    this.api = api;
    this.callbacks = callbacks;
  }

  /**
   * Abre o formulário de criação de campanha em estado limpo (sem modo de edição ativo).
   */
  public openNewCampaignForm(): void {
    this.editingCampaignId = null;
    this.showCampaignForm = true;
    if (this.lastState && this.lastState.currentUser.role === 'DM') {
      void this.render(this.lastState);
    }
  }

  public async render(state: SettingsViewState): Promise<void> {
    this.lastState = state;
    const isDm = state.currentUser.role === 'DM';

    if (isDm && !this.whatsappConfig) {
      try {
        this.whatsappConfig = await this.api.getWhatsAppConfig();
      } catch {
        this.whatsappConfig = null;
      }
    }

    DomHelper.clear(this.container);

    const headerActions: HTMLElement[] = [];
    if (isDm) {
      const toggleFormBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(this.showCampaignForm ? 'bi-x-lg' : 'bi-plus-lg', 'me-1'),
          this.showCampaignForm ? 'Fechar Formulário' : 'Nova Campanha'
        ]
      });
      toggleFormBtn.addEventListener('click', () => {
        this.showCampaignForm = !this.showCampaignForm;
        if (!this.showCampaignForm) {
          this.editingCampaignId = null;
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      headerActions.push(toggleFormBtn);
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Configurações da Mesa & Conta',
        isDm
          ? 'Gerencie suas campanhas, provedor WhatsApp em sessão, conta e layout do VTT.'
          : 'Consulte sua conta autenticada, mesas vinculadas e preferências visuais do VTT.',
        'bi-gear-fill',
        headerActions
      )
    );

    if (isDm && (this.showCampaignForm || this.editingCampaignId !== null)) {
      this.container.appendChild(this.buildCampaignFormCard(state));
    }

    const grid = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    leftCol.appendChild(this.buildCampaignsManagementCard(state, isDm));
    if (isDm) {
      leftCol.appendChild(this.buildWhatsAppConfigCard());
    }

    rightCol.appendChild(this.buildAccountCard(state.currentUser));
    rightCol.appendChild(this.buildLayoutPreferencesCard(state.layoutPreferences));

    grid.append(leftCol, rightCol);
    this.container.appendChild(grid);
  }

  private buildCampaignsManagementCard(state: SettingsViewState, isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [
              DomHelper.icon('bi-map-fill'),
              isDm ? 'Gerenciar Campanhas' : 'Campanhas Disponíveis'
            ]
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: `${state.campaigns.length} mesa(s)`
          })
        ]
      })
    );

    if (state.campaigns.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-map',
          'Nenhuma campanha cadastrada',
          isDm
            ? 'Clique em "Nova Campanha" acima para criar sua primeira mesa de D&D.'
            : 'Peça ao Mestre para vincular seu usuário/e-mail a uma campanha.'
        )
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const camp of state.campaigns) {
      const isSelected = camp.id === state.activeCampaignId;
      const box = DomHelper.createElement('div', {
        className: `vtt-subcard p-3 ${isSelected ? 'border-warning' : ''}`
      });

      box.appendChild(
        DomHelper.createElement('div', {
          className: 'd-flex flex-wrap justify-content-between align-items-start gap-2 mb-2',
          children: [
            DomHelper.createElement('div', {
              className: 'min-w-0',
              children: [
                DomHelper.createElement('div', { className: 'fw-bold', text: camp.name }),
                DomHelper.createElement('div', {
                  className: 'xsmall vtt-muted',
                  text: `${camp.systemVersion} • ${camp.playerCount ?? 0} jogador(es) • Próx.: ${DomHelper.formatDateTime(
                    camp.nextSessionAt
                  )}`
                })
              ]
            }),
            DomHelper.createElement('span', {
              className: DomHelper.getStatusBadgeClass(camp.status),
              text: camp.status
            })
          ]
        })
      );

      box.appendChild(
        DomHelper.createElement('p', {
          className: 'xsmall vtt-muted mb-3',
          text: camp.description || 'Sem descrição cadastrada.'
        })
      );

      const actions = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2' });
      const selectBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${isSelected ? 'btn-vtt-gold' : 'btn-vtt-gold-outline'}`,
        attrs: { type: 'button' },
        text: isSelected ? 'Mesa Ativa' : 'Selecionar Mesa'
      });
      selectBtn.addEventListener('click', () => void this.callbacks.onSelectCampaign(camp.id));
      actions.appendChild(selectBtn);

      if (isDm) {
        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
        });
        editBtn.addEventListener('click', () => {
          this.editingCampaignId = camp.id;
          this.showCampaignForm = true;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-trash', 'me-1'), 'Excluir']
        });
        delBtn.addEventListener('click', () => void this.handleDeleteCampaign(camp));

        actions.append(editBtn, delBtn);
      }

      box.appendChild(actions);
      list.appendChild(box);
    }

    card.appendChild(list);
    return card;
  }

  private buildCampaignFormCard(state: SettingsViewState): HTMLElement {
    const editing =
      this.editingCampaignId !== null
        ? state.campaigns.find((c) => c.id === this.editingCampaignId) ?? null
        : null;

    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 mb-4' });
    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            text: editing ? `Editar Campanha: ${editing.name}` : 'Criar Nova Campanha'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-3' });

    const nameIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120', placeholder: 'Ex.: A Maldição de Strahd' }
    });
    nameIn.value = editing?.name ?? '';

    const systemIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '60' }
    });
    systemIn.value = editing?.systemVersion ?? 'D&D 5e';

    const statusSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const status of ['PLANEJAMENTO', 'ATIVA', 'PAUSADA', 'CONCLUIDA'] as CampaignStatus[]) {
      const opt = DomHelper.createElement('option', { text: status, attrs: { value: status } });
      if ((editing?.status ?? 'ATIVA') === status) {
        opt.selected = true;
      }
      statusSelect.appendChild(opt);
    }

    const nextIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'datetime-local' }
    });
    nextIn.value = DomHelper.toDateTimeLocalValue(editing?.nextSessionAt);

    const descIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: { rows: '3', maxlength: '2000', placeholder: 'Sinopse, ambientação e premissas da mesa...' }
    });
    descIn.value = editing?.description ?? '';

    const wrap = (label: string, el: HTMLElement, colClass: string): HTMLElement => {
      const col = DomHelper.createElement('div', { className: colClass });
      col.append(
        DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: label }),
        el
      );
      return col;
    };

    form.append(
      wrap('Nome da Campanha', nameIn, 'col-12 col-md-6'),
      wrap('Sistema / Edição', systemIn, 'col-12 col-md-6'),
      wrap('Status', statusSelect, 'col-12 col-md-6'),
      wrap('Próxima Sessão (Opcional)', nextIn, 'col-12 col-md-6'),
      wrap('Descrição / Ambientação', descIn, 'col-12')
    );

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Alterações' : 'Criar Campanha'
      })
    );

    const cancelBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancelBtn.addEventListener('click', () => {
      this.editingCampaignId = null;
      this.showCampaignForm = false;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });
    btns.appendChild(cancelBtn);
    form.appendChild(btns);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleSaveCampaign({
        name: nameIn.value,
        systemVersion: systemIn.value,
        status: statusSelect.value as CampaignStatus,
        nextSessionAt: nextIn.value ? new Date(nextIn.value).toISOString() : null,
        description: descIn.value
      });
    });

    card.appendChild(form);
    return card;
  }

  private buildWhatsAppConfigCard(): HTMLElement {
    const cfg = this.whatsappConfig;
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-whatsapp'), 'Provedor WhatsApp (Sessão)']
          }),
          DomHelper.createElement('span', { className: 'vtt-badge vtt-badge-neutral', text: 'RF10' })
        ]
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
      attrs: { type: 'text', maxlength: '300', placeholder: 'URL da API (opcional para link_only/cloud_api)' }
    });
    urlIn.value = cfg?.apiUrl ?? '';

    const tokenIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'password',
        maxlength: '500',
        placeholder: cfg?.apiToken ? `Atual: ${cfg.apiToken}` : 'API Token / Key'
      }
    });

    const phoneIdIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', maxlength: '80', placeholder: 'Phone Number ID (Meta Cloud)' }
    });
    phoneIdIn.value = cfg?.phoneNumberId ?? '';

    const instanceIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', maxlength: '80', placeholder: 'Instância (Evolution API)' }
    });
    instanceIn.value = cfg?.instanceName ?? '';

    const wrap = (lbl: string, el: HTMLElement, colClass: string): HTMLElement => {
      const c = DomHelper.createElement('div', { className: colClass });
      c.append(DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: lbl }), el);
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
        className: 'btn btn-vtt-gold-outline btn-sm w-100',
        attrs: { type: 'submit' },
        children: [DomHelper.icon('bi-check2-circle', 'me-1'), 'Aplicar Configuração em Sessão']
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
          DomHelper.showToast('Configuração do WhatsApp atualizada para esta sessão!', 'success');
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Erro ao atualizar configuração WhatsApp.',
            'danger'
          );
        }
      })();
    });

    card.appendChild(form);
    return card;
  }

  private buildAccountCard(user: UserDTO): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-person-badge-fill'), 'Conta Autenticada']
          }),
          DomHelper.createElement('span', {
            className: user.role === 'DM' ? 'vtt-badge vtt-badge-gold' : 'vtt-badge vtt-badge-info',
            text: user.role === 'DM' ? 'Mestre (DM)' : 'Jogador (PLAYER)'
          })
        ]
      })
    );

    const rows = DomHelper.createElement('div', { className: 'vstack gap-2 small' });
    const items: Array<[string, string]> = [
      ['Usuário', user.username],
      ['E-mail', user.email],
      ['Perfil', user.role === 'DM' ? 'Mestre da Mesa (DM)' : 'Jogador (PLAYER)'],
      ['Cadastro', DomHelper.formatDateOnly(user.createdAt)]
    ];

    for (const [label, value] of items) {
      rows.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 d-flex justify-content-between align-items-center gap-2',
          children: [
            DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: label }),
            DomHelper.createElement('strong', { className: 'small text-truncate', text: value })
          ]
        })
      );
    }

    card.appendChild(rows);
    return card;
  }

  private buildLayoutPreferencesCard(prefs: LayoutPreferences): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-layout-three-columns'), 'Preferências de Layout VTT']
          })
        ]
      })
    );

    const makeSwitch = (
      id: string,
      label: string,
      hint: string,
      checked: boolean,
      onChange: (nextValue: boolean) => void
    ): HTMLElement => {
      const wrap = DomHelper.createElement('div', { className: 'vtt-subcard p-2 px-3' });
      const formCheck = DomHelper.createElement('div', { className: 'form-check form-switch mb-0' });
      const input = DomHelper.createElement('input', {
        className: 'form-check-input',
        attrs: { type: 'checkbox', role: 'switch', id }
      });
      input.checked = checked;
      input.addEventListener('change', () => onChange(input.checked));

      const lbl = DomHelper.createElement('label', {
        className: 'form-check-label small fw-semibold',
        attrs: { for: id },
        text: label
      });

      formCheck.append(input, lbl);
      wrap.append(
        formCheck,
        DomHelper.createElement('div', { className: 'xsmall vtt-muted mt-1', text: hint })
      );
      return wrap;
    };

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    list.appendChild(
      makeSwitch(
        'pref-left-collapsed',
        'Recolher barra de navegação esquerda',
        'Mantém mais espaço horizontal para fichas e statblocks.',
        prefs.defaultLeftCollapsed,
        (next) => {
          const updated: LayoutPreferences = { ...prefs, defaultLeftCollapsed: next };
          this.callbacks.onLayoutPreferencesChanged(updated);
          if (this.lastState) {
            this.lastState = { ...this.lastState, layoutPreferences: updated };
          }
        }
      )
    );

    list.appendChild(
      makeSwitch(
        'pref-right-collapsed',
        'Recolher painel direito (Informações Rápidas)',
        'Oculta o painel lateral direito até ser reaberto na barra superior.',
        prefs.defaultRightCollapsed,
        (next) => {
          const updated: LayoutPreferences = { ...prefs, defaultRightCollapsed: next };
          this.callbacks.onLayoutPreferencesChanged(updated);
          if (this.lastState) {
            this.lastState = { ...this.lastState, layoutPreferences: updated };
          }
        }
      )
    );

    card.appendChild(list);
    return card;
  }

  private async handleSaveCampaign(input: CampaignInput): Promise<void> {
    try {
      if (this.editingCampaignId !== null) {
        await this.api.updateCampaign(this.editingCampaignId, input);
        this.editingCampaignId = null;
        DomHelper.showToast('Campanha atualizada com sucesso!', 'success');
      } else {
        const created = await this.api.createCampaign(input);
        DomHelper.showToast(`Campanha "${created.name}" criada!`, 'success');
        await this.callbacks.onSelectCampaign(created.id);
      }
      this.showCampaignForm = false;
      await this.callbacks.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar campanha.', 'danger');
    }
  }

  private async handleDeleteCampaign(campaign: CampaignDTO): Promise<void> {
    if (!window.confirm(`Excluir a campanha "${campaign.name}" e todos os dados vinculados?`)) {
      return;
    }
    try {
      await this.api.deleteCampaign(campaign.id);
      if (this.editingCampaignId === campaign.id) {
        this.editingCampaignId = null;
        this.showCampaignForm = false;
      }
      DomHelper.showToast('Campanha excluída.', 'info');
      await this.callbacks.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir campanha.', 'danger');
    }
  }
}
