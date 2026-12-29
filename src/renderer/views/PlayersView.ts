import type {
  CampaignDTO,
  CampaignPlayerDTO,
  CharacterDTO,
  PlayerDTO,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface PlayersViewState {
  currentUser: UserDTO;
  activeCampaign: CampaignDTO | null;
  players: PlayerDTO[];
  linkedPlayers: CampaignPlayerDTO[];
  characters: CharacterDTO[];
}

/**
 * View dedicada ao módulo de Jogadores: participantes da mesa,
 * personagens associados e diretório/perfil de jogadores.
 */
export class PlayersView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-players');
  private readonly api: ApiClient;
  private readonly onDataChanged: () => Promise<void>;
  private readonly onNavigate?: (viewKey: string) => void;

  private editingPlayerId: number | null = null;
  private showPlayerForm = false;
  private lastState: PlayersViewState | null = null;

  constructor(
    api: ApiClient,
    onDataChanged: () => Promise<void>,
    onNavigate?: (viewKey: string) => void
  ) {
    this.api = api;
    this.onDataChanged = onDataChanged;
    this.onNavigate = onNavigate;
  }

  public async render(state: PlayersViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const isDm = state.currentUser.role === 'DM';
    const newBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm',
      attrs: { type: 'button' },
      children: [
        DomHelper.icon(this.showPlayerForm ? 'bi-x-lg' : 'bi-person-plus-fill', 'me-1'),
        this.showPlayerForm ? 'Fechar Formulário' : isDm ? 'Novo Jogador' : 'Meu Perfil de Jogador'
      ]
    });
    newBtn.addEventListener('click', () => {
      this.showPlayerForm = !this.showPlayerForm;
      if (!this.showPlayerForm) {
        this.editingPlayerId = null;
      }
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Jogadores da Campanha',
        state.activeCampaign
          ? `Mesa ativa: ${state.activeCampaign.name} • Participantes e personagens associados.`
          : 'Gerencie os participantes e perfis de jogador.',
        'bi-people-fill',
        [newBtn]
      )
    );

    if (this.showPlayerForm || this.editingPlayerId !== null) {
      this.container.appendChild(this.buildPlayerFormCard(state));
    }

    const row = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-3' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-3' });

    leftCol.appendChild(this.buildCampaignParticipantsCard(state, isDm));
    rightCol.appendChild(this.buildPlayersDirectoryCard(state, isDm));

    row.append(leftCol, rightCol);
    this.container.appendChild(row);
  }

  private buildCampaignParticipantsCard(state: PlayersViewState, isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });
    const camp = state.activeCampaign;

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [
              DomHelper.icon('bi-shield-fill-check'),
              camp ? `Participantes em ${camp.name}` : 'Participantes da Campanha'
            ]
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: `${state.linkedPlayers.length} na mesa`
          })
        ]
      })
    );

    if (!camp) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-map',
          'Nenhuma campanha selecionada',
          'Selecione uma campanha na barra lateral para gerenciar os participantes vinculados.'
        )
      );
      return card;
    }

    if (isDm) {
      const linkedIds = new Set(state.linkedPlayers.map((lp) => lp.playerId));
      const availablePlayers = state.players.filter((p) => !linkedIds.has(p.id));

      const linkRow = DomHelper.createElement('div', { className: 'input-group input-group-sm mb-3' });
      const select = DomHelper.createElement('select', { className: 'form-select' });

      if (availablePlayers.length === 0) {
        select.appendChild(
          DomHelper.createElement('option', {
            text: 'Todos os jogadores cadastrados já estão vinculados',
            attrs: { value: '' }
          })
        );
        select.disabled = true;
      } else {
        for (const p of availablePlayers) {
          select.appendChild(
            DomHelper.createElement('option', {
              text: `${p.name} (${p.whatsappPhone})`,
              attrs: { value: String(p.id) }
            })
          );
        }
      }

      const linkBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-person-plus', 'me-1'), 'Vincular à Mesa']
      });
      linkBtn.disabled = availablePlayers.length === 0;
      linkBtn.addEventListener('click', () => {
        const playerId = Number(select.value);
        if (playerId > 0) {
          void this.handleLinkPlayer(camp.id, playerId);
        }
      });

      linkRow.append(select, linkBtn);
      card.appendChild(linkRow);
    }

    if (state.linkedPlayers.length === 0) {
      card.appendChild(
        DomHelper.createElement('p', {
          className: 'small vtt-muted mb-0',
          text: 'Nenhum jogador vinculado a esta campanha ainda.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const lp of state.linkedPlayers) {
      const associatedChars = state.characters.filter((c) => c.playerId === lp.playerId);
      const participantContact = `${lp.whatsappPhone}${lp.email ? ` • ${lp.email}` : ''}`;

      const box = DomHelper.createElement('div', { className: 'vtt-subcard p-3' });
      const top = DomHelper.createElement('div', {
        className: 'vtt-card-row mb-2',
        children: [
          DomHelper.createElement('div', {
            className: 'd-flex align-items-center gap-2 vtt-card-row-content min-w-0',
            children: [
              DomHelper.createElement('div', {
                className: 'vtt-portrait',
                text: DomHelper.getInitials(lp.playerName)
              }),
              DomHelper.createElement('div', {
                className: 'vtt-card-row-content min-w-0',
                children: [
                  DomHelper.createElement('div', {
                    className: 'fw-semibold vtt-wrap-text',
                    text: lp.playerName
                  }),
                  DomHelper.createElement('div', {
                    className: 'xsmall vtt-muted vtt-truncate-line',
                    text: participantContact,
                    attrs: { title: participantContact }
                  }),
                  DomHelper.createElement('div', {
                    className: 'xsmall vtt-muted vtt-wrap-text',
                    text: `Na mesa desde ${DomHelper.formatDateOnly(lp.joinedAt)}`
                  })
                ]
              })
            ]
          })
        ]
      });

      const rightControls = DomHelper.createElement('div', {
        className: 'vtt-card-row-actions gap-2 flex-shrink-0'
      });
      const hasAutoWhatsApp = Boolean(
        lp.whatsappPhone?.trim() && (lp.hasCallMeBotKey ?? lp.callmebotApiKey?.trim())
      );
      rightControls.appendChild(
        DomHelper.createElement('span', {
          className: hasAutoWhatsApp ? 'vtt-badge vtt-badge-success' : 'vtt-badge vtt-badge-neutral',
          text: hasAutoWhatsApp ? 'WhatsApp Auto' : 'Link Manual',
          attrs: {
            title: hasAutoWhatsApp
              ? 'CallMeBot API Key configurada para envio automático'
              : 'Sem CallMeBot API Key — usará link manual wa.me'
          }
        })
      );
      rightControls.appendChild(
        DomHelper.createElement('span', {
          className: lp.isActive ? 'vtt-badge vtt-badge-success' : 'vtt-badge vtt-badge-neutral',
          text: lp.isActive ? 'Ativo' : 'Inativo'
        })
      );

      if (isDm) {
        const unlinkBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button', title: 'Remover da campanha' },
          children: [DomHelper.icon('bi-person-dash')]
        });
        unlinkBtn.addEventListener('click', () => void this.handleUnlinkPlayer(camp.id, lp.playerId));
        rightControls.appendChild(unlinkBtn);
      }

      top.appendChild(rightControls);
      box.appendChild(top);

      // Personagens associados
      const charsWrap = DomHelper.createElement('div', {
        className: 'pt-2 border-top border-secondary-subtle d-flex flex-wrap align-items-center gap-2'
      });
      charsWrap.appendChild(
        DomHelper.createElement('span', {
          className: 'xsmall vtt-muted',
          text: 'Personagens:'
        })
      );

      if (associatedChars.length === 0) {
        charsWrap.appendChild(
          DomHelper.createElement('span', {
            className: 'xsmall vtt-muted fst-italic',
            text: 'Nenhum personagem criado nesta campanha'
          })
        );
      } else {
        for (const ch of associatedChars) {
          const chip = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall mw-100 vtt-wrap-text text-start',
            attrs: { type: 'button' },
            children: [
              DomHelper.icon(DomHelper.getClassIcon(ch.characterClass), 'me-1 text-gold'),
              `${ch.name} (${ch.characterClass} Nv ${ch.level})`
            ]
          });
          if (this.onNavigate) {
            chip.addEventListener('click', () => this.onNavigate?.('characters'));
          }
          charsWrap.appendChild(chip);
        }
      }

      box.appendChild(charsWrap);
      list.appendChild(box);
    }

    card.appendChild(list);
    return card;
  }

  private buildPlayersDirectoryCard(state: PlayersViewState, isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [
              DomHelper.icon('bi-person-lines-fill'),
              isDm ? 'Diretório de Jogadores' : 'Jogadores Visíveis'
            ]
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: String(state.players.length)
          })
        ]
      })
    );

    if (state.players.length === 0) {
      card.appendChild(
        DomHelper.createElement('p', {
          className: 'small vtt-muted mb-0',
          text: 'Nenhum jogador cadastrado ainda.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const player of state.players) {
      const canEdit =
        isDm ||
        player.userId === state.currentUser.id ||
        (Boolean(player.email) &&
          player.email.toLowerCase() === state.currentUser.email.toLowerCase());

      const charCount = state.characters.filter((c) => c.playerId === player.id).length;
      const contactText = `${player.whatsappPhone}${player.email ? ` • ${player.email}` : ''}`;
      const notesText = `${charCount} ficha(s) na mesa${player.notes ? ` • ${player.notes}` : ''}`;

      const row = DomHelper.createElement('div', {
        className: 'vtt-subcard p-2 px-3 vtt-card-row',
        children: [
          DomHelper.createElement('div', {
            className: 'vtt-card-row-content min-w-0',
            children: [
              DomHelper.createElement('div', {
                className: 'fw-semibold small vtt-wrap-text',
                text: player.name
              }),
              DomHelper.createElement('div', {
                className: 'xsmall vtt-muted vtt-truncate-line',
                text: contactText,
                attrs: { title: contactText }
              }),
              player.notes || charCount > 0
                ? DomHelper.createElement('div', {
                    className: 'xsmall vtt-muted vtt-wrap-text',
                    text: notesText
                  })
                : null
            ]
          })
        ]
      });

      const acts = DomHelper.createElement('div', {
        className: 'vtt-card-row-actions flex-shrink-0'
      });
      const hasAutoWhatsApp = Boolean(
        player.whatsappPhone?.trim() && (player.hasCallMeBotKey ?? player.callmebotApiKey?.trim())
      );
      acts.appendChild(
        DomHelper.createElement('span', {
          className: hasAutoWhatsApp ? 'vtt-badge vtt-badge-success' : 'vtt-badge vtt-badge-neutral',
          text: hasAutoWhatsApp ? 'WhatsApp Auto' : 'Link Manual'
        })
      );
      if (canEdit) {
        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm',
          attrs: { type: 'button', title: 'Editar jogador' },
          children: [DomHelper.icon('bi-pencil')]
        });
        editBtn.addEventListener('click', () => {
          this.editingPlayerId = player.id;
          this.showPlayerForm = true;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });
        acts.appendChild(editBtn);
      }

      if (isDm) {
        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button', title: 'Excluir jogador' },
          children: [DomHelper.icon('bi-trash')]
        });
        delBtn.addEventListener('click', () => void this.handleDeletePlayer(player));
        acts.appendChild(delBtn);
      }

      row.appendChild(acts);
      list.appendChild(row);
    }

    card.appendChild(list);
    return card;
  }

  private buildPlayerFormCard(state: PlayersViewState): HTMLElement {
    const editing =
      this.editingPlayerId !== null
        ? state.players.find((p) => p.id === this.editingPlayerId) ?? null
        : null;
    const isPlayerRole = state.currentUser.role === 'PLAYER';

    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 mb-4' });
    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            text: editing ? `Editar Jogador: ${editing.name}` : 'Cadastrar Jogador'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-3' });

    const nameIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120', placeholder: 'Nome do jogador' }
    });
    nameIn.value = editing?.name ?? (isPlayerRole && !editing ? state.currentUser.username : '');

    const phoneIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '30', placeholder: '+55 (41) 99999-8888' }
    });
    phoneIn.value = editing?.whatsappPhone ?? '';

    const emailIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'email', maxlength: '160', placeholder: 'email@jogador.com' }
    });
    emailIn.value =
      editing?.email ?? (isPlayerRole && !editing ? state.currentUser.email : '');
    if (isPlayerRole) {
      emailIn.readOnly = true;
    }

    const notesIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', maxlength: '1000', placeholder: 'Disponibilidade, preferências de mesa...' }
    });
    notesIn.value = editing?.notes ?? '';

    const callmebotSecret = DomHelper.createSecretInputGroup({
      placeholder: 'Opcional: chave gerada pelo bot CallMeBot (ex.: 1234567)',
      maxLength: 64
    });
    callmebotSecret.input.value = editing?.callmebotApiKey ?? '';

    const callmebotHelp = DomHelper.createElement('details', {
      className: 'xsmall vtt-muted mt-1'
    });
    callmebotHelp.append(
      DomHelper.createElement('summary', {
        className: 'text-gold',
        text: 'Como ativar o WhatsApp automático em 3 passos (CallMeBot)',
        attrs: { style: 'cursor: pointer;' }
      }),
      DomHelper.createElement('ol', {
        className: 'mb-0 mt-1 ps-3',
        children: [
          DomHelper.createElement('li', {
            text: 'Adicione o número oficial do bot CallMeBot aos contatos (+34 644 71 98 39 ou o número exibido em callmebot.com/blog/free-api-whatsapp-messages/).'
          }),
          DomHelper.createElement('li', {
            text: 'Envie exatamente a mensagem: I allow callmebot to send me messages.'
          }),
          DomHelper.createElement('li', {
            text: 'Cole aqui a API Key pessoal respondida pelo bot. Sem chave, o sistema gera link manual wa.me.'
          })
        ]
      })
    );

    const wrap = (label: string, el: HTMLElement, colClass: string): HTMLElement => {
      const col = DomHelper.createElement('div', { className: colClass });
      col.append(
        DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: label }),
        el
      );
      return col;
    };

    const callmebotCol = wrap('CallMeBot API Key (WhatsApp)', callmebotSecret.group, 'col-12 col-md-6');
    callmebotCol.appendChild(callmebotHelp);

    form.append(
      wrap('Nome do Jogador', nameIn, 'col-12 col-md-4'),
      wrap('WhatsApp', phoneIn, 'col-12 col-md-4'),
      wrap(isPlayerRole ? 'E-mail (conta vinculada)' : 'E-mail (vincula conta Player)', emailIn, 'col-12 col-md-4'),
      callmebotCol,
      wrap('Observações', notesIn, 'col-12 col-md-6')
    );

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Alterações' : 'Cadastrar Jogador'
      })
    );

    const cancelBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancelBtn.addEventListener('click', () => {
      this.editingPlayerId = null;
      this.showPlayerForm = false;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });
    btns.appendChild(cancelBtn);
    form.appendChild(btns);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleSavePlayer({
        name: nameIn.value,
        whatsappPhone: phoneIn.value,
        callmebotApiKey: callmebotSecret.input.value.trim() || null,
        email: emailIn.value,
        notes: notesIn.value
      });
    });

    card.appendChild(form);
    return card;
  }

  private async handleLinkPlayer(campaignId: number, playerId: number): Promise<void> {
    try {
      await this.api.linkPlayerToCampaign(campaignId, playerId);
      DomHelper.showToast('Jogador vinculado à campanha!', 'success');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao vincular jogador.', 'danger');
    }
  }

  private async handleUnlinkPlayer(campaignId: number, playerId: number): Promise<void> {
    try {
      await this.api.unlinkPlayerFromCampaign(campaignId, playerId);
      DomHelper.showToast('Jogador desvinculado da campanha.', 'info');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao desvincular jogador.', 'danger');
    }
  }

  private async handleSavePlayer(input: {
    name: string;
    whatsappPhone: string;
    callmebotApiKey: string | null;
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
      this.showPlayerForm = false;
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
        this.showPlayerForm = false;
      }
      DomHelper.showToast('Jogador excluído.', 'info');
      await this.onDataChanged();
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir jogador.', 'danger');
    }
  }
}
