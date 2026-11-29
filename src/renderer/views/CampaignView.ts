import type {
  CampaignDTO,
  CampaignPlayerDTO,
  CampaignStatus,
  PlayerDTO,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface CampaignViewState {
  currentUser: UserDTO;
  campaigns: CampaignDTO[];
  players: PlayerDTO[];
  activeCampaignId: number | null;
}

/**
 * View de Campanhas, Jogadores e Grupos (RF01, RF02 e RF03 - parte de jogadores).
 */
export class CampaignView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-campaigns');
  private readonly api: ApiClient;
  private readonly onSelectCampaign: (campaignId: number) => Promise<void>;
  private readonly onDataChanged: () => Promise<void>;

  private editingCampaignId: number | null = null;
  private editingPlayerId: number | null = null;
  private lastState: CampaignViewState | null = null;
  private linkedPlayers: CampaignPlayerDTO[] = [];

  constructor(
    api: ApiClient,
    onSelectCampaign: (campaignId: number) => Promise<void>,
    onDataChanged: () => Promise<void>
  ) {
    this.api = api;
    this.onSelectCampaign = onSelectCampaign;
    this.onDataChanged = onDataChanged;
  }

  public async render(state: CampaignViewState): Promise<void> {
    this.lastState = state;
    if (state.activeCampaignId) {
      try {
        this.linkedPlayers = await this.api.listCampaignPlayers(state.activeCampaignId);
      } catch {
        this.linkedPlayers = [];
      }
    } else {
      this.linkedPlayers = [];
    }

    DomHelper.clear(this.container);
    const isDm = state.currentUser.role === 'DM';

    const header = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center mb-4 gap-2',
      children: [
        DomHelper.createElement('div', {
          children: [
            DomHelper.createElement('h2', {
              className: 'h4 fw-bold text-gold mb-1',
              text: 'Campanhas & Grupos de Jogadores'
            }),
            DomHelper.createElement('p', {
              className: 'text-secondary small mb-0',
              text: isDm
                ? 'Gerencie suas mesas de D&D, cadastre jogadores e vincule grupos às campanhas.'
                : 'Visualize as campanhas em que você participa e gerencie seu perfil de jogador.'
            })
          ]
        })
      ]
    });

    const row = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    leftCol.appendChild(this.buildCampaignListCard(state, isDm));
    if (isDm) {
      leftCol.appendChild(this.buildCampaignFormCard(state));
    }

    rightCol.appendChild(this.buildGroupCard(state, isDm));
    rightCol.appendChild(this.buildPlayersDirectoryCard(state, isDm));

    row.append(leftCol, rightCol);
    this.container.append(header, row);
  }

  private buildCampaignListCard(state: CampaignViewState, isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-map', 'me-2 text-warning'), 'Campanhas Cadastradas']
      })
    );

    if (state.campaigns.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-secondary mb-0 small',
          text: isDm
            ? 'Nenhuma campanha cadastrada ainda. Crie sua primeira campanha abaixo.'
            : 'Você ainda não está vinculado a nenhuma campanha.'
        })
      );
      card.appendChild(body);
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const camp of state.campaigns) {
      const isSelected = camp.id === state.activeCampaignId;
      const item = DomHelper.createElement('div', {
        className: `p-3 rpg-subcard ${isSelected ? 'border-warning' : ''}`
      });

      const statusBadgeClass =
        camp.status === 'ATIVA'
          ? 'text-bg-success'
          : camp.status === 'PLANEJAMENTO'
            ? 'text-bg-info'
            : camp.status === 'PAUSADA'
              ? 'text-bg-warning'
              : 'text-bg-secondary';

      const topRow = DomHelper.createElement('div', {
        className: 'd-flex justify-content-between align-items-start gap-2 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', {
                className: 'fw-bold text-light',
                text: camp.name
              }),
              DomHelper.createElement('div', {
                className: 'small text-secondary',
                text: `${camp.systemVersion} • ${camp.playerCount ?? 0} jogador(es) • Próx. sessão: ${DomHelper.formatDateTime(
                  camp.nextSessionAt
                )}`
              })
            ]
          }),
          DomHelper.createElement('span', {
            className: `badge ${statusBadgeClass}`,
            text: camp.status
          })
        ]
      });

      const desc = DomHelper.createElement('p', {
        className: 'small text-secondary mb-3',
        text: camp.description || 'Sem descrição.'
      });

      const actions = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2' });
      const selectBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${isSelected ? 'btn-warning' : 'btn-outline-warning'}`,
        attrs: { type: 'button' },
        text: isSelected ? 'Mesa Selecionada' : 'Selecionar Mesa'
      });
      selectBtn.addEventListener('click', () => void this.onSelectCampaign(camp.id));
      actions.appendChild(selectBtn);

      if (isDm) {
        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-sm btn-outline-light',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
        });
        editBtn.addEventListener('click', () => {
          this.editingCampaignId = camp.id;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-sm btn-outline-danger',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-trash', 'me-1'), 'Excluir']
        });
        delBtn.addEventListener('click', () => void this.handleDeleteCampaign(camp));

        actions.append(editBtn, delBtn);
      }

      item.append(topRow, desc, actions);
      list.appendChild(item);
    }

    body.appendChild(list);
    card.appendChild(body);
    return card;
  }

  private buildCampaignFormCard(state: CampaignViewState): HTMLElement {
    const editing =
      this.editingCampaignId !== null
        ? state.campaigns.find((c) => c.id === this.editingCampaignId) ?? null
        : null;

    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        text: editing ? `Editar Campanha: ${editing.name}` : 'Nova Campanha de D&D'
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-3' });

    const nameInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120', placeholder: 'Ex.: A Maldição de Strahd' }
    });
    nameInput.value = editing?.name ?? '';

    const systemInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '60' }
    });
    systemInput.value = editing?.systemVersion ?? 'D&D 5e';

    const statusSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const status of ['PLANEJAMENTO', 'ATIVA', 'PAUSADA', 'CONCLUIDA'] as CampaignStatus[]) {
      const opt = DomHelper.createElement('option', { text: status, attrs: { value: status } });
      if ((editing?.status ?? 'ATIVA') === status) {
        opt.selected = true;
      }
      statusSelect.appendChild(opt);
    }

    const nextSessionInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'datetime-local' }
    });
    nextSessionInput.value = DomHelper.toDateTimeLocalValue(editing?.nextSessionAt);

    const descInput = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: { rows: '2', maxlength: '2000', placeholder: 'Sinopse, ambientação e notas gerais...' }
    });
    descInput.value = editing?.description ?? '';

    form.append(
      this.wrapField('Nome da Campanha', nameInput, 'col-12 col-md-6'),
      this.wrapField('Sistema / Edição', systemInput, 'col-12 col-md-6'),
      this.wrapField('Status', statusSelect, 'col-12 col-md-6'),
      this.wrapField('Próxima Sessão (Opcional)', nextSessionInput, 'col-12 col-md-6'),
      this.wrapField('Descrição', descInput, 'col-12')
    );

    const btnRow = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2' });
    const submitBtn = DomHelper.createElement('button', {
      className: 'btn btn-warning btn-sm fw-semibold',
      attrs: { type: 'submit' },
      text: editing ? 'Salvar Alterações' : 'Criar Campanha'
    });
    btnRow.appendChild(submitBtn);

    if (editing) {
      const cancelBtn = DomHelper.createElement('button', {
        className: 'btn btn-outline-secondary btn-sm',
        attrs: { type: 'button' },
        text: 'Cancelar'
      });
      cancelBtn.addEventListener('click', () => {
        this.editingCampaignId = null;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      btnRow.appendChild(cancelBtn);
    }

    form.appendChild(btnRow);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleSaveCampaign({
        name: nameInput.value,
        systemVersion: systemInput.value,
        status: statusSelect.value as CampaignStatus,
        nextSessionAt: nextSessionInput.value ? new Date(nextSessionInput.value).toISOString() : null,
        description: descInput.value
      });
    });

    body.appendChild(form);
    card.appendChild(body);
    return card;
  }

  private buildGroupCard(state: CampaignViewState, isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    const activeCamp = state.campaigns.find((c) => c.id === state.activeCampaignId) ?? null;
    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [
          DomHelper.icon('bi-people-fill', 'me-2 text-warning'),
          activeCamp ? `Grupo da Mesa: ${activeCamp.name}` : 'Grupo da Campanha'
        ]
      })
    );

    if (!activeCamp) {
      body.appendChild(
        DomHelper.createElement('p', {
          className: 'small text-secondary mb-0',
          text: 'Selecione ou crie uma campanha para visualizar e vincular jogadores.'
        })
      );
      card.appendChild(body);
      return card;
    }

    if (isDm) {
      const linkedIds = new Set(this.linkedPlayers.map((lp) => lp.playerId));
      const availablePlayers = state.players.filter((p) => !linkedIds.has(p.id));

      const linkRow = DomHelper.createElement('div', { className: 'input-group input-group-sm mb-3' });
      const select = DomHelper.createElement('select', { className: 'form-select' });
      if (availablePlayers.length === 0) {
        select.appendChild(
          DomHelper.createElement('option', {
            text: 'Todos os jogadores cadastrados já estão na mesa',
            attrs: { value: '' }
          })
        );
        select.disabled = true;
      } else {
        for (const player of availablePlayers) {
          select.appendChild(
            DomHelper.createElement('option', {
              text: `${player.name} (${player.whatsappPhone})`,
              attrs: { value: String(player.id) }
            })
          );
        }
      }

      const linkBtn = DomHelper.createElement('button', {
        className: 'btn btn-warning fw-semibold',
        attrs: { type: 'button' },
        text: 'Vincular'
      });
      linkBtn.disabled = availablePlayers.length === 0;
      linkBtn.addEventListener('click', () => {
        const playerId = Number(select.value);
        if (playerId > 0) {
          void this.handleLinkPlayer(activeCamp.id, playerId);
        }
      });

      linkRow.append(select, linkBtn);
      body.appendChild(linkRow);
    }

    if (this.linkedPlayers.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'small text-secondary',
          text: 'Nenhum jogador vinculado a esta campanha.'
        })
      );
    } else {
      const ul = DomHelper.createElement('div', { className: 'vstack gap-2' });
      for (const lp of this.linkedPlayers) {
        const row = DomHelper.createElement('div', {
          className: 'd-flex justify-content-between align-items-center p-2 rpg-subcard',
          children: [
            DomHelper.createElement('div', {
              children: [
                DomHelper.createElement('div', { className: 'fw-semibold small', text: lp.playerName }),
                DomHelper.createElement('div', {
                  className: 'text-secondary small',
                  text: `${lp.whatsappPhone}${lp.email ? ` • ${lp.email}` : ''}`
                })
              ]
            })
          ]
        });

        if (isDm) {
          const removeBtn = DomHelper.createElement('button', {
            className: 'btn btn-outline-danger btn-sm',
            attrs: { type: 'button', title: 'Remover da campanha' },
            children: [DomHelper.icon('bi-person-dash')]
          });
          removeBtn.addEventListener('click', () => void this.handleUnlinkPlayer(activeCamp.id, lp.playerId));
          row.appendChild(removeBtn);
        }
        ul.appendChild(row);
      }
      body.appendChild(ul);
    }

    card.appendChild(body);
    return card;
  }

  private buildPlayersDirectoryCard(state: CampaignViewState, isDm: boolean): HTMLElement {
    const editing =
      this.editingPlayerId !== null
        ? state.players.find((p) => p.id === this.editingPlayerId) ?? null
        : null;

    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [
          DomHelper.icon('bi-person-lines-fill', 'me-2 text-warning'),
          editing ? `Editar Jogador: ${editing.name}` : 'Cadastro de Jogadores'
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2 mb-3' });
    const nameInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', placeholder: 'Nome do jogador' }
    });
    nameInput.value = editing?.name ?? '';

    const phoneInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', placeholder: '+55 (41) 99999-8888' }
    });
    phoneInput.value = editing?.whatsappPhone ?? '';

    const emailInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'email', placeholder: 'email@jogador.com (opcional)' }
    });
    emailInput.value = editing?.email ?? (state.currentUser.role === 'PLAYER' && !editing ? state.currentUser.email : '');

    const notesInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', placeholder: 'Disponibilidade / observações' }
    });
    notesInput.value = editing?.notes ?? '';

    form.append(
      this.wrapField('Nome', nameInput, 'col-12 col-md-6'),
      this.wrapField('WhatsApp', phoneInput, 'col-12 col-md-6'),
      this.wrapField('E-mail (vincula conta Player)', emailInput, 'col-12 col-md-6'),
      this.wrapField('Notas', notesInput, 'col-12 col-md-6')
    );

    const btnCol = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2 mt-2' });
    btnCol.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-outline-warning btn-sm fw-semibold',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Jogador' : 'Cadastrar Jogador'
      })
    );
    if (editing) {
      const cancel = DomHelper.createElement('button', {
        className: 'btn btn-outline-secondary btn-sm',
        attrs: { type: 'button' },
        text: 'Cancelar'
      });
      cancel.addEventListener('click', () => {
        this.editingPlayerId = null;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      btnCol.appendChild(cancel);
    }
    form.appendChild(btnCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleSavePlayer({
        name: nameInput.value,
        whatsappPhone: phoneInput.value,
        email: emailInput.value,
        notes: notesInput.value
      });
    });

    body.appendChild(form);

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    if (state.players.length === 0) {
      list.appendChild(
        DomHelper.createElement('div', {
          className: 'small text-secondary',
          text: 'Nenhum jogador cadastrado ainda.'
        })
      );
    } else {
      for (const player of state.players) {
        const canEdit =
          isDm ||
          player.userId === state.currentUser.id ||
          (player.email && player.email.toLowerCase() === state.currentUser.email.toLowerCase());

        const row = DomHelper.createElement('div', {
          className: 'd-flex justify-content-between align-items-center p-2 rpg-subcard',
          children: [
            DomHelper.createElement('div', {
              className: 'text-truncate pe-2',
              children: [
                DomHelper.createElement('div', { className: 'fw-semibold small', text: player.name }),
                DomHelper.createElement('div', {
                  className: 'text-secondary small text-truncate',
                  text: `${player.whatsappPhone}${player.email ? ` • ${player.email}` : ''}`
                })
              ]
            })
          ]
        });

        const acts = DomHelper.createElement('div', { className: 'd-flex gap-1' });
        if (canEdit) {
          const editBtn = DomHelper.createElement('button', {
            className: 'btn btn-outline-light btn-sm',
            attrs: { type: 'button', title: 'Editar' },
            children: [DomHelper.icon('bi-pencil')]
          });
          editBtn.addEventListener('click', () => {
            this.editingPlayerId = player.id;
            if (this.lastState) {
              void this.render(this.lastState);
            }
          });
          acts.appendChild(editBtn);
        }
        if (isDm) {
          const delBtn = DomHelper.createElement('button', {
            className: 'btn btn-outline-danger btn-sm',
            attrs: { type: 'button', title: 'Excluir' },
            children: [DomHelper.icon('bi-trash')]
          });
          delBtn.addEventListener('click', () => void this.handleDeletePlayer(player));
          acts.appendChild(delBtn);
        }
        row.appendChild(acts);
        list.appendChild(row);
      }
    }

    body.appendChild(list);
    card.appendChild(body);
    return card;
  }

  private wrapField(label: string, control: HTMLElement, colClass: string): HTMLElement {
    const col = DomHelper.createElement('div', { className: colClass });
    col.append(
      DomHelper.createElement('label', { className: 'form-label small mb-1', text: label }),
      control
    );
    return col;
  }

  private async handleSaveCampaign(input: {
    name: string;
    description: string;
    systemVersion: string;
    status: CampaignStatus;
    nextSessionAt: string | null;
  }): Promise<void> {
    try {
      if (this.editingCampaignId !== null) {
        await this.api.updateCampaign(this.editingCampaignId, input);
        DomHelper.showToast('Campanha atualizada com sucesso!', 'success');
        this.editingCampaignId = null;
      } else {
        const created = await this.api.createCampaign(input);
        DomHelper.showToast(`Campanha "${created.name}" criada!`, 'success');
        await this.onSelectCampaign(created.id);
      }
      await this.onDataChanged();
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
      }
      DomHelper.showToast('Campanha excluída.', 'info');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir campanha.', 'danger');
    }
  }

  private async handleLinkPlayer(campaignId: number, playerId: number): Promise<void> {
    try {
      await this.api.linkPlayerToCampaign(campaignId, playerId);
      DomHelper.showToast('Jogador vinculado à mesa!', 'success');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao vincular jogador.', 'danger');
    }
  }

  private async handleUnlinkPlayer(campaignId: number, playerId: number): Promise<void> {
    try {
      await this.api.unlinkPlayerFromCampaign(campaignId, playerId);
      DomHelper.showToast('Jogador desvinculado da mesa.', 'info');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao desvincular jogador.', 'danger');
    }
  }

  private async handleSavePlayer(input: {
    name: string;
    whatsappPhone: string;
    email: string;
    notes: string;
  }): Promise<void> {
    try {
      if (this.editingPlayerId !== null) {
        await this.api.updatePlayer(this.editingPlayerId, input);
        DomHelper.showToast('Jogador atualizado!', 'success');
        this.editingPlayerId = null;
      } else {
        await this.api.createPlayer(input);
        DomHelper.showToast('Jogador cadastrado!', 'success');
      }
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar jogador.', 'danger');
    }
  }

  private async handleDeletePlayer(player: PlayerDTO): Promise<void> {
    if (!window.confirm(`Excluir o jogador "${player.name}"?`)) {
      return;
    }
    try {
      await this.api.deletePlayer(player.id);
      if (this.editingPlayerId === player.id) {
        this.editingPlayerId = null;
      }
      DomHelper.showToast('Jogador excluído.', 'info');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir jogador.', 'danger');
    }
  }
}
