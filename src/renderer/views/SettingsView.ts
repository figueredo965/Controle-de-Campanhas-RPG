import type {
  ApiIntegrationsConfigDTO,
  CampaignDTO,
  CampaignInput,
  CampaignStatus,
  PluginCatalogDTO,
  SystemSchemaDTO,
  SystemSchemaInput,
  UserDTO,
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
  private integrationsConfig: ApiIntegrationsConfigDTO | null = null;
  private systems: SystemSchemaDTO[] = [];
  private pluginCatalog: PluginCatalogDTO | null = null;
  private showSystemEditor = false;
  private editingSystemId: string | null = null;
  private systemEditorMode: 'visual' | 'json' = 'visual';
  private draftSystem: SystemSchemaInput | null = null;
  private duplicatingSystem: SystemSchemaDTO | null = null;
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

    try {
      this.systems = await this.api.listSystemSchemas();
    } catch {
      this.systems = [];
    }

    if (isDm) {
      try {
        this.integrationsConfig = await this.api.getIntegrationsConfig();
      } catch {
        this.integrationsConfig = null;
      }
      try {
        this.pluginCatalog = await this.api.listPlugins();
      } catch {
        this.pluginCatalog = null;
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
          ? 'Gerencie suas campanhas, chaves de APIs salvas no dispositivo, conta e layout do VTT.'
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
    leftCol.appendChild(this.buildSystemSchemasCard(isDm));
    if (isDm) {
      leftCol.appendChild(this.buildPluginsCard());
      leftCol.appendChild(this.buildApiIntegrationsCard());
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
    systemIn.value = editing?.systemVersion ?? 'D&D 5e (2014)';

    const systemSchemaSelect = DomHelper.createElement('select', {
      className: 'form-select form-select-sm'
    });
    const customOpt = DomHelper.createElement('option', {
      text: 'Texto livre / Personalizado',
      attrs: { value: '' }
    });
    systemSchemaSelect.appendChild(customOpt);
    for (const sys of this.systems) {
      const sourceTag =
        sys.source === 'builtin' ? 'Oficial' : sys.source === 'plugin' ? 'Plugin' : 'Próprio';
      const opt = DomHelper.createElement('option', {
        text: `${sys.name} (${sourceTag})`,
        attrs: { value: sys.id }
      });
      if ((editing?.systemId ?? 'dnd-5e-2014') === sys.id) {
        opt.selected = true;
      }
      systemSchemaSelect.appendChild(opt);
    }
    systemSchemaSelect.addEventListener('change', () => {
      const selected = this.systems.find((s) => s.id === systemSchemaSelect.value);
      if (selected) {
        systemIn.value = selected.name;
      }
    });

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
      wrap('Sistema (Multi-Sistema)', systemSchemaSelect, 'col-12 col-md-6'),
      wrap('Rótulo / Edição exibida', systemIn, 'col-12 col-md-6'),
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
        systemId: systemSchemaSelect.value || null,
        systemVersion: systemIn.value,
        status: statusSelect.value as CampaignStatus,
        nextSessionAt: nextIn.value ? new Date(nextIn.value).toISOString() : null,
        description: descIn.value
      });
    });

    card.appendChild(form);
    return card;
  }

  private buildApiIntegrationsCard(): HTMLElement {
    const cfg = this.integrationsConfig;
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-key-fill'), 'Chaves & Provedores de APIs']
          }),
          DomHelper.createElement('span', {
            className: `vtt-badge ${cfg?.encryptionProtected ? 'vtt-badge-success' : 'vtt-badge-neutral'}`,
            text: cfg?.encryptionProtected ? 'Cofre Seguro SO' : 'Salvo no Dispositivo'
          })
        ]
      })
    );

    card.appendChild(
      DomHelper.createElement('p', {
        className: 'xsmall vtt-muted mb-3',
        text: 'Configure chaves diretamente pelo app (persistidas localmente com prioridade sobre o .env, sem editar código). Deixe campos de senha em branco para preservar o valor atual.'
      })
    );

    const form = DomHelper.createElement('form', { className: 'vstack gap-3' });

    // 1. Freesound API
    const fsBox = DomHelper.createElement('div', { className: 'vtt-subcard p-3' });
    const fsSource = cfg?.freesound.source ?? 'none';
    const fsBadgeClass = cfg?.freesound.configured ? 'vtt-badge-success' : 'vtt-badge-warning';
    const fsBadgeText = cfg?.freesound.configured
      ? `Configurada (${DomHelper.formatApiSourceLabel(fsSource)})`
      : 'Não configurada';

    fsBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-row align-items-center mb-2',
        children: [
          DomHelper.createElement('strong', {
            className: 'small text-gold vtt-card-row-content',
            text: 'Freesound API v2 (Efeitos Sonoros SFX)'
          }),
          DomHelper.createElement('span', { className: `vtt-badge ${fsBadgeClass}`, text: fsBadgeText })
        ]
      })
    );

    const fsSecret = DomHelper.createSecretInputGroup({
      placeholder: cfg?.freesound.maskedApiKey
        ? `Chave atual: ${cfg.freesound.maskedApiKey}`
        : 'Cole sua FREESOUND_API_KEY (freesound.org/apiv2/apply/)',
      maxLength: 300
    });

    const fsRow = DomHelper.createElement('div', { className: 'd-flex gap-2 align-items-center' });
    fsSecret.group.classList.add('flex-grow-1');
    fsRow.appendChild(fsSecret.group);

    if (fsSource === 'app') {
      const clearFsBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm flex-shrink-0',
        attrs: { type: 'button', title: 'Remover chave salva no app' },
        text: 'Limpar'
      });
      clearFsBtn.addEventListener('click', () => {
        void this.handleResetIntegrations('freesound', 'Chave da Freesound API removida do app.');
      });
      fsRow.appendChild(clearFsBtn);
    }
    fsBox.appendChild(fsRow);
    form.appendChild(fsBox);

    // 2. Tradutor MyMemory (Opcional)
    const trBox = DomHelper.createElement('div', { className: 'vtt-subcard p-3' });
    const trSource = cfg?.translation.source ?? 'none';
    trBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-row align-items-center mb-2',
        children: [
          DomHelper.createElement('strong', {
            className: 'small text-gold vtt-card-row-content',
            text: 'Tradutor EN → PT-BR (MyMemory)'
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: trSource === 'none' ? 'Pública (sem chave)' : DomHelper.formatApiSourceLabel(trSource)
          })
        ]
      })
    );

    const emailIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'email',
        maxlength: '160',
        placeholder: 'Opcional: e-mail de contato para ampliar cota diária gratuita'
      }
    });
    emailIn.value = cfg?.translation.contactEmail ?? '';
    trBox.appendChild(emailIn);
    form.appendChild(trBox);

    // 3. WhatsApp API (RF10 — CallMeBot por jogador + fallback wa.me)
    const waBox = DomHelper.createElement('div', { className: 'vtt-subcard p-3' });
    const waSource = cfg?.whatsapp.source ?? 'none';
    waBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-row align-items-center mb-2',
        children: [
          DomHelper.createElement('strong', {
            className: 'small text-gold vtt-card-row-content',
            text: 'Notificações WhatsApp (RF10 — CallMeBot + wa.me)'
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: waSource === 'none' ? 'Padrão CallMeBot' : DomHelper.formatApiSourceLabel(waSource)
          })
        ]
      })
    );

    const waGrid = DomHelper.createElement('div', { className: 'row g-2' });
    const provSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['callmebot', 'CallMeBot (WhatsApp Automático + Fallback wa.me)'],
      ['link_only', 'Somente Links Manuais (wa.me)']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if ((cfg?.whatsapp.provider ?? 'callmebot') === val) {
        opt.selected = true;
      }
      provSelect.appendChild(opt);
    }

    const urlIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'text',
        maxlength: '300',
        placeholder: 'Opcional (padrão: https://api.callmebot.com/whatsapp.php)'
      }
    });
    urlIn.value = cfg?.whatsapp.apiUrl ?? '';

    const wrap = (lbl: string, el: HTMLElement, colClass: string): HTMLElement => {
      const c = DomHelper.createElement('div', { className: colClass });
      c.append(DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: lbl }), el);
      return c;
    };

    waGrid.append(
      wrap('Provedor de Notificação', provSelect, 'col-12 col-md-6'),
      wrap('Endpoint CallMeBot (Opcional)', urlIn, 'col-12 col-md-6')
    );
    waBox.appendChild(waGrid);
    waBox.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall vtt-muted mt-2',
        text: 'A CallMeBot API Key é individual por jogador e deve ser cadastrada no perfil de cada jogador em "Jogadores". Quem ainda não tiver chave receberá um link manual wa.me.'
      })
    );
    form.appendChild(waBox);

    const actions = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2' });
    const saveBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm flex-grow-1',
      attrs: { type: 'submit' },
      children: [DomHelper.icon('bi-check2-circle', 'me-1'), 'Salvar Chaves no Dispositivo']
    });
    actions.appendChild(saveBtn);

    if (fsSource === 'app' || waSource === 'app' || trSource === 'app') {
      const resetAllBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-arrow-counterclockwise', 'me-1'), 'Restaurar Padrões (.env)']
      });
      resetAllBtn.addEventListener('click', () => {
        if (!window.confirm('Remover todas as chaves/configurações salvas no aplicativo e restaurar padrões do .env?')) {
          return;
        }
        void this.handleResetIntegrations('all', 'Configurações restauradas para o padrão do .env.');
      });
      actions.appendChild(resetAllBtn);
    }

    form.appendChild(actions);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          saveBtn.disabled = true;
          this.integrationsConfig = await this.api.saveIntegrationsConfig({
            freesoundApiKey: fsSecret.input.value.trim() || undefined,
            translationContactEmail: emailIn.value.trim(),
            whatsapp: {
              provider: provSelect.value as WhatsAppProvider,
              apiUrl: urlIn.value.trim()
            }
          });
          DomHelper.showToast('Chaves e configurações de APIs salvas e ativadas!', 'success');
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Erro ao salvar configurações de APIs.',
            'danger'
          );
        } finally {
          saveBtn.disabled = false;
        }
      })();
    });

    card.appendChild(form);
    return card;
  }

  private async handleResetIntegrations(
    scope: 'all' | 'freesound' | 'whatsapp' | 'translation',
    successMessage: string
  ): Promise<void> {
    try {
      this.integrationsConfig = await this.api.resetIntegrationsConfig(scope);
      DomHelper.showToast(successMessage, 'info');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Erro ao restaurar configurações de APIs.',
        'danger'
      );
    }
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

  private createBlankSystemDraft(): SystemSchemaInput {
    return {
      id: 'meu-sistema-rpg',
      name: 'Meu Sistema RPG',
      version: '1.0',
      attributes: [
        { id: 'for', label: 'Força', shortLabel: 'FOR', min: 1, max: 20, defaultValue: 10 },
        { id: 'des', label: 'Destreza', shortLabel: 'DES', min: 1, max: 20, defaultValue: 10 }
      ],
      savingThrows: [],
      skills: [{ id: 'atletismo', label: 'Atletismo', attributeId: 'for' }],
      resources: [
        { id: 'pv', label: 'Pontos de Vida', shortLabel: 'PV', defaultMax: 10, min: 0, max: 9999, recharge: 'long_rest' }
      ],
      formulas: [{ key: 'roll_check', label: 'Teste Padrão', expression: '1d20 + attr' }]
    };
  }

  private buildSystemSchemasCard(isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    const headerActions: HTMLElement[] = [];
    if (isDm) {
      const newBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(this.showSystemEditor ? 'bi-x-lg' : 'bi-plus-lg', 'me-1'),
          this.showSystemEditor ? 'Fechar Construtor' : 'Novo Sistema'
        ]
      });
      newBtn.addEventListener('click', () => {
        this.showSystemEditor = !this.showSystemEditor;
        this.duplicatingSystem = null;
        if (this.showSystemEditor) {
          this.editingSystemId = null;
          this.systemEditorMode = 'visual';
          this.draftSystem = this.createBlankSystemDraft();
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      headerActions.push(newBtn);
    }

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-journal-code'), 'Sistemas de RPG (Multi-Sistema)']
          }),
          DomHelper.createElement('div', {
            className: 'd-flex align-items-center gap-2',
            children: [
              DomHelper.createElement('span', {
                className: 'vtt-badge vtt-badge-neutral',
                text: `${this.systems.length} sistema(s)`
              }),
              ...headerActions
            ]
          })
        ]
      })
    );

    if (isDm && this.duplicatingSystem) {
      card.appendChild(this.buildDuplicateSystemBox(this.duplicatingSystem));
    }

    if (isDm && this.showSystemEditor && this.draftSystem) {
      card.appendChild(this.buildSystemEditorBox(this.draftSystem));
    }

    if (this.systems.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-journal-code',
          'Nenhum sistema disponível',
          'Verifique a conexão com o processo principal ou recarregue os plugins.'
        )
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const sys of this.systems) {
      const badgeClass =
        sys.source === 'builtin'
          ? 'vtt-badge vtt-badge-gold'
          : sys.source === 'plugin'
            ? 'vtt-badge vtt-badge-info'
            : 'vtt-badge vtt-badge-success';
      const badgeLabel =
        sys.source === 'builtin' ? 'Oficial' : sys.source === 'plugin' ? 'Plugin' : 'Próprio';

      const row = DomHelper.createElement('div', {
        className: 'vtt-subcard p-3 d-flex flex-wrap justify-content-between align-items-center gap-2'
      });

      row.appendChild(
        DomHelper.createElement('div', {
          className: 'min-w-0',
          children: [
            DomHelper.createElement('div', {
              className: 'd-flex align-items-center gap-2 flex-wrap',
              children: [
                DomHelper.createElement('strong', { className: 'small', text: sys.name }),
                DomHelper.createElement('span', { className: badgeClass, text: badgeLabel })
              ]
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted',
              text: `ID: ${sys.id} • v${sys.version} • ${sys.attributes.length} atrib. • ${sys.skills.length} períc. • ${sys.resources.length} rec.`
            })
          ]
        })
      );

      if (isDm) {
        const actions = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-1' });
        const dupBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm xsmall',
          attrs: { type: 'button', title: 'Duplicar sistema para personalizar' },
          children: [DomHelper.icon('bi-files', 'me-1'), 'Duplicar']
        });
        dupBtn.addEventListener('click', () => {
          this.duplicatingSystem = sys;
          this.showSystemEditor = false;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });
        actions.appendChild(dupBtn);

        if (!sys.isBuiltIn && sys.source === 'custom') {
          const editBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm xsmall',
            attrs: { type: 'button' },
            children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
          });
          editBtn.addEventListener('click', () => {
            this.editingSystemId = sys.id;
            this.showSystemEditor = true;
            this.duplicatingSystem = null;
            this.draftSystem = {
              id: sys.id,
              name: sys.name,
              version: sys.version,
              attributes: sys.attributes.map((a) => ({ ...a })),
              savingThrows: sys.savingThrows.map((s) => ({ ...s })),
              skills: sys.skills.map((k) => ({ ...k })),
              resources: sys.resources.map((r) => ({ ...r })),
              formulas: sys.formulas.map((f) => ({ ...f }))
            };
            if (this.lastState) {
              void this.render(this.lastState);
            }
          });

          const delBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-danger-outline btn-sm xsmall',
            attrs: { type: 'button' },
            children: [DomHelper.icon('bi-trash')]
          });
          delBtn.addEventListener('click', () => void this.handleDeleteSystem(sys));
          actions.append(editBtn, delBtn);
        }

        row.appendChild(actions);
      }

      list.appendChild(row);
    }

    card.appendChild(list);
    return card;
  }

  private buildDuplicateSystemBox(source: SystemSchemaDTO): HTMLElement {
    const box = DomHelper.createElement('form', { className: 'vtt-subcard p-3 mb-3 border-warning' });
    box.appendChild(
      DomHelper.createElement('div', {
        className: 'small fw-semibold text-gold mb-2',
        text: `Duplicar "${source.name}"`
      })
    );
    const idIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '78', placeholder: 'novo-id-slug' }
    });
    idIn.value = `${source.id}-custom`;

    const nameIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120', placeholder: 'Nome do novo sistema' }
    });
    nameIn.value = `${source.name} (Custom)`;

    const grid = DomHelper.createElement('div', { className: 'row g-2 mb-2' });
    const c1 = DomHelper.createElement('div', { className: 'col-12 col-sm-5' });
    c1.append(DomHelper.createElement('label', { className: 'xsmall vtt-label', text: 'Novo ID (slug)' }), idIn);
    const c2 = DomHelper.createElement('div', { className: 'col-12 col-sm-7' });
    c2.append(DomHelper.createElement('label', { className: 'xsmall vtt-label', text: 'Nome' }), nameIn);
    grid.append(c1, c2);
    box.appendChild(grid);

    const btns = DomHelper.createElement('div', { className: 'd-flex gap-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'submit' },
        text: 'Criar Cópia'
      })
    );
    const cancel = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancel.addEventListener('click', () => {
      this.duplicatingSystem = null;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });
    btns.appendChild(cancel);
    box.appendChild(btns);

    box.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          await this.api.duplicateSystemSchema(source.id, idIn.value.trim(), nameIn.value.trim());
          this.duplicatingSystem = null;
          DomHelper.showToast('Sistema duplicado com sucesso!', 'success');
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao duplicar sistema.', 'danger');
        }
      })();
    });

    return box;
  }

  private buildSystemEditorBox(draft: SystemSchemaInput): HTMLElement {
    const box = DomHelper.createElement('div', { className: 'vtt-subcard p-3 mb-3 border-warning' });

    const tabs = DomHelper.createElement('div', { className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mb-3' });
    tabs.appendChild(
      DomHelper.createElement('strong', {
        className: 'small text-gold',
        text: this.editingSystemId ? `Editando Sistema: ${this.editingSystemId}` : 'Construtor de Sistema Próprio'
      })
    );
    const modeBtns = DomHelper.createElement('div', { className: 'btn-group btn-group-sm' });
    const visualBtn = DomHelper.createElement('button', {
      className: `btn ${this.systemEditorMode === 'visual' ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
      attrs: { type: 'button' },
      text: 'Visual'
    });
    const jsonBtn = DomHelper.createElement('button', {
      className: `btn ${this.systemEditorMode === 'json' ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
      attrs: { type: 'button' },
      text: 'JSON Validado'
    });
    visualBtn.addEventListener('click', () => {
      this.systemEditorMode = 'visual';
      if (this.lastState) void this.render(this.lastState);
    });
    jsonBtn.addEventListener('click', () => {
      this.systemEditorMode = 'json';
      if (this.lastState) void this.render(this.lastState);
    });
    modeBtns.append(visualBtn, jsonBtn);
    tabs.appendChild(modeBtns);
    box.appendChild(tabs);

    if (this.systemEditorMode === 'json') {
      const jsonArea = DomHelper.createElement('textarea', {
        className: 'form-control form-control-sm font-monospace xsmall mb-2',
        attrs: { rows: '14' }
      });
      jsonArea.value = JSON.stringify(draft, null, 2);
      box.appendChild(jsonArea);

      const btns = DomHelper.createElement('div', { className: 'd-flex gap-2' });
      const saveBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        text: 'Validar e Salvar JSON'
      });
      saveBtn.addEventListener('click', () => {
        try {
          const parsed = JSON.parse(jsonArea.value) as SystemSchemaInput;
          void this.handleSaveSystem(parsed);
        } catch {
          DomHelper.showToast('JSON inválido. Verifique vírgulas e aspas.', 'warning');
        }
      });
      btns.appendChild(saveBtn);
      box.appendChild(btns);
      return box;
    }

    const form = DomHelper.createElement('form', { className: 'vstack gap-2' });
    const row1 = DomHelper.createElement('div', { className: 'row g-2' });

    const idIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '78' }
    });
    idIn.value = draft.id;
    idIn.readOnly = this.editingSystemId !== null;

    const nameIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120' }
    });
    nameIn.value = draft.name;

    const verIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '40' }
    });
    verIn.value = draft.version;

    const cId = DomHelper.createElement('div', { className: 'col-12 col-sm-4' });
    cId.append(DomHelper.createElement('label', { className: 'xsmall vtt-label', text: 'ID (slug)' }), idIn);
    const cName = DomHelper.createElement('div', { className: 'col-12 col-sm-5' });
    cName.append(DomHelper.createElement('label', { className: 'xsmall vtt-label', text: 'Nome do Sistema' }), nameIn);
    const cVer = DomHelper.createElement('div', { className: 'col-12 col-sm-3' });
    cVer.append(DomHelper.createElement('label', { className: 'xsmall vtt-label', text: 'Versão' }), verIn);
    row1.append(cId, cName, cVer);
    form.appendChild(row1);

    const attrsArea = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm font-monospace xsmall',
      attrs: { rows: '3', placeholder: 'id:label:SIGLA:min:max:padrao (um por linha)' }
    });
    attrsArea.value = draft.attributes
      .map((a) => `${a.id}:${a.label}:${a.shortLabel}:${a.min}:${a.max}:${a.defaultValue}`)
      .join('\n');

    const resArea = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm font-monospace xsmall',
      attrs: { rows: '2', placeholder: 'id:label:SIGLA:padraoMax (um por linha)' }
    });
    resArea.value = draft.resources
      .map((r) => `${r.id}:${r.label}:${r.shortLabel}:${r.defaultMax}`)
      .join('\n');

    const skillsArea = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm font-monospace xsmall',
      attrs: { rows: '2', placeholder: 'id:label:attributeId (um por linha)' }
    });
    skillsArea.value = draft.skills
      .map((s) => `${s.id}:${s.label}:${s.attributeId}`)
      .join('\n');

    form.append(
      DomHelper.createElement('label', { className: 'xsmall vtt-label mb-0', text: 'Atributos (id:Nome:SIGLA:min:max:padrão)' }),
      attrsArea,
      DomHelper.createElement('label', { className: 'xsmall vtt-label mb-0', text: 'Recursos (id:Nome:SIGLA:maxPadrão)' }),
      resArea,
      DomHelper.createElement('label', { className: 'xsmall vtt-label mb-0', text: 'Perícias (id:Nome:attributeId)' }),
      skillsArea
    );

    const saveBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm align-self-start mt-1',
      attrs: { type: 'submit' },
      text: this.editingSystemId ? 'Salvar Sistema' : 'Criar Sistema'
    });
    form.appendChild(saveBtn);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const attributes = attrsArea.value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [id, label, shortLabel, min, max, def] = line.split(':').map((p) => p.trim());
          return {
            id: id || '',
            label: label || id || '',
            shortLabel: shortLabel || (id || '').toUpperCase().slice(0, 3),
            min: Number(min ?? 0),
            max: Number(max ?? 20),
            defaultValue: Number(def ?? 10)
          };
        });

      const resources = resArea.value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [id, label, shortLabel, defaultMax] = line.split(':').map((p) => p.trim());
          return {
            id: id || '',
            label: label || id || '',
            shortLabel: shortLabel || (id || '').toUpperCase().slice(0, 3),
            defaultMax: Number(defaultMax ?? 10),
            min: 0,
            max: 99999,
            recharge: 'manual' as const
          };
        });

      const skills = skillsArea.value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [id, label, attributeId] = line.split(':').map((p) => p.trim());
          return {
            id: id || '',
            label: label || id || '',
            attributeId: attributeId || attributes[0]?.id || 'for'
          };
        });

      void this.handleSaveSystem({
        id: idIn.value.trim(),
        name: nameIn.value.trim(),
        version: verIn.value.trim(),
        attributes,
        savingThrows: draft.savingThrows,
        skills,
        resources,
        formulas: draft.formulas
      });
    });

    box.appendChild(form);
    return box;
  }

  private buildPluginsCard(): HTMLElement {
    const catalog = this.pluginCatalog;
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    const importBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold-outline btn-sm xsmall',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-upload', 'me-1'), 'Importar .json']
    });
    importBtn.addEventListener('click', () => {
      void (async () => {
        try {
          const updated = await this.api.importPluginJson();
          if (updated) {
            this.pluginCatalog = updated;
            DomHelper.showToast('Plugin .json importado e validado!', 'success');
            if (this.lastState) await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao importar plugin.', 'danger');
        }
      })();
    });

    const reloadBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm xsmall',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-arrow-clockwise', 'me-1'), 'Recarregar']
    });
    reloadBtn.addEventListener('click', () => {
      void (async () => {
        try {
          this.pluginCatalog = await this.api.reloadPlugins();
          DomHelper.showToast('Catálogo de plugins recarregado.', 'info');
          if (this.lastState) await this.render(this.lastState);
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao recarregar plugins.', 'danger');
        }
      })();
    });

    const folderBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm xsmall',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-folder2-open', 'me-1'), 'Pasta']
    });
    folderBtn.addEventListener('click', () => {
      void this.api.openPluginsFolder().catch((error) => {
        DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao abrir pasta.', 'danger');
      });
    });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-plug-fill'), 'Plugins / Homebrew (.json)']
          }),
          DomHelper.createElement('div', {
            className: 'd-flex flex-wrap gap-1',
            children: [importBtn, reloadBtn, folderBtn]
          })
        ]
      })
    );

    if (catalog?.pluginsDir) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted mb-2 text-truncate',
          text: `Diretório seguro: ${catalog.pluginsDir}`
        })
      );
    }

    if (catalog && catalog.errors.length > 0) {
      for (const err of catalog.errors) {
        card.appendChild(
          DomHelper.createElement('div', {
            className: 'alert vtt-alert-danger py-2 px-3 xsmall mb-2',
            text: `${err.fileName}: ${err.error}`
          })
        );
      }
    }

    if (!catalog || catalog.plugins.length === 0) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-3 xsmall vtt-muted text-center',
          text: 'Nenhum plugin .json instalado. Suporta sistemas, bestiários, templates de handouts, mapas e tabelas aleatórias.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const p of catalog.plugins) {
      list.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 d-flex justify-content-between align-items-center gap-2',
          children: [
            DomHelper.createElement('div', {
              className: 'min-w-0',
              children: [
                DomHelper.createElement('div', {
                  className: 'small fw-semibold text-truncate',
                  text: `${p.name} v${p.version}`
                }),
                DomHelper.createElement('div', {
                  className: 'xsmall vtt-muted text-truncate',
                  text: `${p.author} • ${p.fileName} • ${p.itemCount} item(ns)`
                })
              ]
            }),
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-info flex-shrink-0',
              text: p.type
            })
          ]
        })
      );
    }
    card.appendChild(list);
    return card;
  }

  private async handleSaveSystem(input: SystemSchemaInput): Promise<void> {
    try {
      if (this.editingSystemId) {
        await this.api.updateSystemSchema(this.editingSystemId, input);
        DomHelper.showToast('Sistema atualizado com sucesso!', 'success');
      } else {
        await this.api.createSystemSchema(input);
        DomHelper.showToast('Novo sistema criado com sucesso!', 'success');
      }
      this.showSystemEditor = false;
      this.editingSystemId = null;
      this.draftSystem = null;
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar sistema.', 'danger');
    }
  }

  private async handleDeleteSystem(sys: SystemSchemaDTO): Promise<void> {
    if (!window.confirm(`Excluir o sistema personalizado "${sys.name}"?`)) {
      return;
    }
    try {
      await this.api.deleteSystemSchema(sys.id);
      DomHelper.showToast('Sistema personalizado excluído.', 'info');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir sistema.', 'danger');
    }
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
