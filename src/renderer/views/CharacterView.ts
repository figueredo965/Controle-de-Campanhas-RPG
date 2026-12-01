import type {
  CharacterDTO,
  CharacterInput,
  DndApiSearchResult,
  PlayerDTO,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface CharacterViewState {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
  players: PlayerDTO[];
}

/**
 * View de Personagens (fichas D&D 5e com atributos, modificadores, PV, CA, XP e atalho para inventário).
 */
export class CharacterView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-characters');
  private readonly api: ApiClient;
  private readonly onOpenInventory?: (characterId: number) => void;
  private readonly onDataChanged?: () => Promise<void>;

  private characters: CharacterDTO[] = [];
  private selectedCharacter: CharacterDTO | null = null;
  private editingCharacterId: number | null = null;
  private showForm = false;
  private searchFilter = '';
  private equipSearchResults: DndApiSearchResult[] = [];
  private lastState: CharacterViewState | null = null;

  constructor(
    api: ApiClient,
    onOpenInventory?: (characterId: number) => void,
    onDataChanged?: () => Promise<void>
  ) {
    this.api = api;
    this.onOpenInventory = onOpenInventory;
    this.onDataChanged = onDataChanged;
  }

  public async render(state: CharacterViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const canCreate = this.getSelectablePlayers(state).length > 0 && state.activeCampaignId !== null;
    const actions: HTMLElement[] = [];

    if (canCreate) {
      const toggleBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(this.showForm ? 'bi-x-lg' : 'bi-person-plus-fill', 'me-1'),
          this.showForm ? 'Fechar Formulário' : 'Novo Personagem'
        ]
      });
      toggleBtn.addEventListener('click', () => {
        this.showForm = !this.showForm;
        if (!this.showForm) {
          this.editingCharacterId = null;
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      actions.push(toggleBtn);
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Personagens da Campanha',
        state.activeCampaignId
          ? `Mesa ativa: ${state.activeCampaignName} • Fichas, modificadores, PV, CA e progressão de XP.`
          : 'Selecione uma campanha na barra lateral para consultar e gerenciar fichas.',
        'bi-person-vcard-fill',
        actions
      )
    );

    if (!state.activeCampaignId) {
      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-person-badge',
          'Nenhuma campanha selecionada',
          'Selecione ou crie uma campanha para visualizar e editar as fichas dos personagens.'
        )
      );
      return;
    }

    try {
      this.characters = await this.api.listCharactersByCampaign(state.activeCampaignId);
      if (this.selectedCharacter) {
        const stillExists = this.characters.some((c) => c.id === this.selectedCharacter?.id);
        this.selectedCharacter = stillExists
          ? await this.api.getCharacter(this.selectedCharacter.id)
          : null;
      }
    } catch (error) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar personagens.'
        })
      );
      return;
    }

    if (this.showForm || this.editingCharacterId !== null) {
      this.container.appendChild(this.buildCharacterFormCard(state));
    }

    const row = DomHelper.createElement('div', { className: 'row g-4' });
    const listCol = DomHelper.createElement('div', {
      className: this.selectedCharacter ? 'col-12 col-xl-7 vstack gap-3' : 'col-12 vstack gap-3'
    });

    listCol.appendChild(this.buildFilterBar());
    listCol.appendChild(this.buildCharacterList(state));
    row.appendChild(listCol);

    if (this.selectedCharacter) {
      const detailCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-3' });
      detailCol.appendChild(this.buildSelectedSheetPanel(state, this.selectedCharacter));
      row.appendChild(detailCol);
    }

    this.container.appendChild(row);
  }

  private getSelectablePlayers(state: CharacterViewState): PlayerDTO[] {
    if (state.currentUser.role === 'DM') {
      return state.players;
    }
    return state.players.filter(
      (p) =>
        p.userId === state.currentUser.id ||
        (Boolean(p.email) && p.email.toLowerCase() === state.currentUser.email.toLowerCase())
    );
  }

  private canModifyCharacter(character: CharacterDTO, state: CharacterViewState): boolean {
    if (state.currentUser.role === 'DM') {
      return true;
    }
    const player = state.players.find((p) => p.id === character.playerId);
    if (!player) {
      return false;
    }
    return (
      player.userId === state.currentUser.id ||
      (Boolean(player.email) && player.email.toLowerCase() === state.currentUser.email.toLowerCase())
    );
  }

  private buildFilterBar(): HTMLElement {
    const bar = DomHelper.createElement('div', {
      className: 'vtt-card p-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2'
    });

    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'search',
        placeholder: 'Filtrar por nome, raça, classe ou jogador...'
      }
    });
    input.style.maxWidth = '340px';
    input.value = this.searchFilter;

    input.addEventListener('input', () => {
      this.searchFilter = input.value;
      const listHost = this.container.querySelector('#character-cards-host');
      if (listHost && this.lastState) {
        const replacement = this.buildCharacterCardsContainer(this.lastState);
        listHost.replaceWith(replacement);
      }
    });

    const countBadge = DomHelper.createElement('span', {
      className: 'vtt-badge vtt-badge-neutral',
      text: `${this.characters.length} ficha(s) na campanha`
    });

    bar.append(input, countBadge);
    return bar;
  }

  private buildCharacterList(state: CharacterViewState): HTMLElement {
    return this.buildCharacterCardsContainer(state);
  }

  private buildCharacterCardsContainer(state: CharacterViewState): HTMLElement {
    const host = DomHelper.createElement('div', {
      className: 'vstack gap-3',
      attrs: { id: 'character-cards-host' }
    });

    const term = this.searchFilter.trim().toLowerCase();
    const filtered = term
      ? this.characters.filter(
          (c) =>
            c.name.toLowerCase().includes(term) ||
            c.race.toLowerCase().includes(term) ||
            c.characterClass.toLowerCase().includes(term) ||
            (c.playerName ?? '').toLowerCase().includes(term)
        )
      : this.characters;

    if (filtered.length === 0) {
      host.appendChild(
        DomHelper.createEmptyState(
          'bi-person-x',
          term ? 'Nenhum personagem encontrado no filtro' : 'Nenhum personagem nesta campanha',
          term
            ? 'Tente outro termo de busca.'
            : 'Clique em "Novo Personagem" acima para criar a primeira ficha da mesa.'
        )
      );
      return host;
    }

    for (const char of filtered) {
      host.appendChild(this.buildCharacterCard(char, state));
    }

    return host;
  }

  private buildCharacterCard(char: CharacterDTO, state: CharacterViewState): HTMLElement {
    const isSelected = this.selectedCharacter?.id === char.id;
    const canEdit = this.canModifyCharacter(char, state);
    const profBonus = DomHelper.getProficiencyBonus(char.level);
    const expectedLevel = DomHelper.getLevelFromXp(char.xp);
    const xpInfo = DomHelper.getXpProgress(char.xp, char.level);
    const hpPercent = char.hpMax > 0 ? (char.hpCurrent / char.hpMax) * 100 : 0;

    const card = DomHelper.createElement('article', {
      className: `vtt-char-card ${isSelected ? 'is-selected' : ''}`
    });

    const header = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-start gap-2 mb-3',
      children: [
        DomHelper.createElement('div', {
          className: 'd-flex align-items-center gap-3 min-w-0',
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
              className: 'min-w-0',
              children: [
                DomHelper.createElement('h3', {
                  className: 'h6 fw-bold mb-0 text-truncate',
                  text: char.name
                }),
                DomHelper.createElement('div', {
                  className: 'xsmall vtt-muted',
                  text: `${char.race} • ${char.characterClass} • Nível ${char.level} • Jogador: ${
                    char.playerName ?? `#${char.playerId}`
                  }`
                })
              ]
            })
          ]
        }),
        DomHelper.createElement('div', {
          className: 'd-flex flex-wrap align-items-center gap-1',
          children: [
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-gold',
              text: `CA ${char.armorClass}`
            }),
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-neutral',
              text: `Prof +${profBonus}`
            }),
            expectedLevel > char.level
              ? DomHelper.createElement('span', {
                  className: 'vtt-badge vtt-badge-success',
                  text: `Pronto p/ Nv ${expectedLevel}`
                })
              : null
          ]
        })
      ]
    });

    // Barra de PV + ajuste rápido (-1 / +1)
    const hpHeader = DomHelper.createElement('div', {
      className: 'd-flex justify-content-between align-items-center xsmall mb-1',
      children: [
        DomHelper.createElement('span', { className: 'vtt-muted', text: 'Pontos de Vida (PV)' }),
        DomHelper.createElement('div', {
          className: 'd-flex align-items-center gap-1',
          children: [
            canEdit ? this.createHpDeltaButton(char, -1) : null,
            DomHelper.createElement('span', {
              className: 'fw-semibold px-1',
              text: `${char.hpCurrent} / ${char.hpMax}`
            }),
            canEdit ? this.createHpDeltaButton(char, 1) : null
          ]
        })
      ]
    });

    const xpHeader = DomHelper.createElement('div', {
      className: 'd-flex justify-content-between xsmall mb-1 mt-2',
      children: [
        DomHelper.createElement('span', { className: 'vtt-muted', text: 'Experiência (XP)' }),
        DomHelper.createElement('span', {
          className: 'vtt-muted',
          text: xpInfo.nextLevelXp
            ? `${char.xp.toLocaleString('pt-BR')} / ${xpInfo.nextLevelXp.toLocaleString('pt-BR')} XP`
            : `${char.xp.toLocaleString('pt-BR')} XP (Nível Máximo)`
        })
      ]
    });

    const vitals = DomHelper.createElement('div', {
      className: 'mb-3',
      children: [
        hpHeader,
        DomHelper.createProgressBar(hpPercent, 'hp', `PV de ${char.name}`),
        xpHeader,
        DomHelper.createProgressBar(xpInfo.percent, 'xp', `XP de ${char.name}`)
      ]
    });

    const statsGrid = DomHelper.createAbilityGrid(char);

    const footer = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2 border-top border-secondary-subtle'
    });

    const leftBtns = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2' });
    const detailBtn = DomHelper.createElement('button', {
      className: `btn btn-sm ${isSelected ? 'btn-vtt-gold' : 'btn-vtt-gold-outline'}`,
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-journal-bookmark', 'me-1'), isSelected ? 'Ficha Aberta' : 'Inspecionar']
    });
    detailBtn.addEventListener('click', () => void this.selectCharacter(char.id));
    leftBtns.appendChild(detailBtn);

    if (this.onOpenInventory) {
      const invModuleBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-backpack2', 'me-1'), 'Abrir Inventário']
      });
      invModuleBtn.addEventListener('click', () => this.onOpenInventory?.(char.id));
      leftBtns.appendChild(invModuleBtn);
    }

    const rightBtns = DomHelper.createElement('div', { className: 'd-flex gap-1' });
    if (canEdit) {
      const editBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button', title: 'Editar ficha' },
        children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
      });
      editBtn.addEventListener('click', () => {
        this.editingCharacterId = char.id;
        this.showForm = true;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });

      const delBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        attrs: { type: 'button', title: 'Excluir personagem' },
        children: [DomHelper.icon('bi-trash')]
      });
      delBtn.addEventListener('click', () => void this.handleDeleteCharacter(char));
      rightBtns.append(editBtn, delBtn);
    }

    footer.append(leftBtns, rightBtns);
    card.append(header, vitals, statsGrid, footer);
    return card;
  }

  private createHpDeltaButton(char: CharacterDTO, delta: number): HTMLButtonElement {
    const btn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm py-0 px-1 xsmall',
      attrs: { type: 'button', title: delta > 0 ? 'Curar +1 PV' : 'Dano -1 PV' },
      text: delta > 0 ? '+1' : '-1'
    });
    btn.addEventListener('click', () => void this.handleQuickHpAdjust(char, delta));
    return btn;
  }

  private buildCharacterFormCard(state: CharacterViewState): HTMLElement {
    const editing =
      this.editingCharacterId !== null
        ? this.characters.find((c) => c.id === this.editingCharacterId) ?? null
        : null;

    const selectablePlayers = this.getSelectablePlayers(state);
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 mb-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            text: editing ? `Editar Ficha: ${editing.name}` : 'Criar Novo Personagem'
          })
        ]
      })
    );

    if (selectablePlayers.length === 0) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-muted small mb-0',
          text: 'Cadastre um jogador (ou vincule seu e-mail no módulo Jogadores) antes de criar um personagem.'
        })
      );
      return card;
    }

    const form = DomHelper.createElement('form', { className: 'row g-2' });

    const playerSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const p of selectablePlayers) {
      const opt = DomHelper.createElement('option', {
        text: p.name,
        attrs: { value: String(p.id) }
      });
      if (editing?.playerId === p.id) {
        opt.selected = true;
      }
      playerSelect.appendChild(opt);
    }

    const nameIn = this.textInput(editing?.name ?? '', 'Ex.: Thorin Escudo de Carvalho');
    const raceIn = this.textInput(editing?.race ?? '', 'Ex.: Anão da Montanha');
    const classIn = this.textInput(editing?.characterClass ?? '', 'Ex.: Guerreiro');

    const levelIn = this.numInput(editing?.level ?? 1, 1, 20);
    const hpCurIn = this.numInput(editing?.hpCurrent ?? 12, 0, 99999);
    const hpMaxIn = this.numInput(editing?.hpMax ?? 12, 1, 99999);
    const acIn = this.numInput(editing?.armorClass ?? 15, 1, 99);
    const xpIn = this.numInput(editing?.xp ?? 0, 0, 10000000);

    const strIn = this.numInput(editing?.strength ?? 10, 1, 30);
    const dexIn = this.numInput(editing?.dexterity ?? 10, 1, 30);
    const conIn = this.numInput(editing?.constitution ?? 10, 1, 30);
    const intIn = this.numInput(editing?.intelligence ?? 10, 1, 30);
    const wisIn = this.numInput(editing?.wisdom ?? 10, 1, 30);
    const chaIn = this.numInput(editing?.charisma ?? 10, 1, 30);

    const notesIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: { rows: '2', maxlength: '3000', placeholder: 'Antecedente, magias preparadas, traços e perícias...' }
    });
    notesIn.value = editing?.notes ?? '';

    form.append(
      this.field('Jogador', playerSelect, 'col-12 col-md-4'),
      this.field('Nome do Personagem', nameIn, 'col-12 col-md-4'),
      this.field('Raça', raceIn, 'col-6 col-md-2'),
      this.field('Classe', classIn, 'col-6 col-md-2'),
      this.field('Nível', levelIn, 'col-4 col-md-2'),
      this.field('CA', acIn, 'col-4 col-md-2'),
      this.field('PV Atual', hpCurIn, 'col-4 col-md-2'),
      this.field('PV Máximo', hpMaxIn, 'col-6 col-md-3'),
      this.field('XP Acumulado', xpIn, 'col-6 col-md-3'),
      this.field('FOR', strIn, 'col-4 col-md-2'),
      this.field('DES', dexIn, 'col-4 col-md-2'),
      this.field('CON', conIn, 'col-4 col-md-2'),
      this.field('INT', intIn, 'col-4 col-md-2'),
      this.field('SAB', wisIn, 'col-4 col-md-2'),
      this.field('CAR', chaIn, 'col-4 col-md-2'),
      this.field('Notas da Ficha', notesIn, 'col-12')
    );

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2 mt-3' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Ficha' : 'Criar Personagem'
      })
    );

    const cancel = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancel.addEventListener('click', () => {
      this.editingCharacterId = null;
      this.showForm = false;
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
      const input: CharacterInput = {
        campaignId: state.activeCampaignId,
        playerId: Number(playerSelect.value),
        name: nameIn.value,
        race: raceIn.value,
        characterClass: classIn.value,
        level: Number(levelIn.value),
        hpCurrent: Number(hpCurIn.value),
        hpMax: Number(hpMaxIn.value),
        armorClass: Number(acIn.value),
        strength: Number(strIn.value),
        dexterity: Number(dexIn.value),
        constitution: Number(conIn.value),
        intelligence: Number(intIn.value),
        wisdom: Number(wisIn.value),
        charisma: Number(chaIn.value),
        xp: Number(xpIn.value),
        notes: notesIn.value
      };
      void this.handleSaveCharacter(input);
    });

    card.appendChild(form);
    return card;
  }

  private buildSelectedSheetPanel(state: CharacterViewState, char: CharacterDTO): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });
    const items = char.items ?? [];
    const totalWeight = items.reduce((acc, item) => acc + item.quantity * item.weight, 0);
    const capacity = char.strength * 15;
    const canModify = this.canModifyCharacter(char, state);

    const closeBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-icon btn-sm',
      attrs: { type: 'button', title: 'Fechar inspeção' },
      children: [DomHelper.icon('bi-x-lg')]
    });
    closeBtn.addEventListener('click', () => {
      this.selectedCharacter = null;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 text-truncate',
            children: [DomHelper.icon('bi-backpack2-fill', 'me-2'), char.name]
          }),
          closeBtn
        ]
      })
    );

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-subcard p-3 mb-3',
        children: [
          DomHelper.createElement('div', {
            className: 'xsmall vtt-muted mb-1',
            text: `Carga: ${totalWeight.toFixed(2)} lb / ${capacity} lb (15 × FOR)`
          }),
          char.notes
            ? DomHelper.createElement('div', { className: 'small rpg-pre mt-2', text: char.notes })
            : DomHelper.createElement('div', {
                className: 'xsmall vtt-muted fst-italic',
                text: 'Sem anotações adicionais na ficha.'
              })
        ]
      })
    );

    if (canModify) {
      const itemNameIn = this.textInput('', 'Nome do item (ex.: Espada Longa)');
      const itemQtyIn = this.numInput(1, 1, 99999);
      const itemWeightIn = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: { type: 'number', min: '0', max: '99999', step: '0.1', required: 'true' }
      });
      itemWeightIn.value = '1';
      const itemCatIn = this.textInput('Equipamento', 'Categoria');
      const itemDescIn = this.textInput('', 'Descrição / bônus');
      itemDescIn.required = false;

      const apiSearchRow = DomHelper.createElement('div', { className: 'input-group input-group-sm mb-2' });
      const apiQueryIn = DomHelper.createElement('input', {
        className: 'form-control',
        attrs: { type: 'text', placeholder: 'Buscar item D&D 5e (ex.: longsword)...' }
      });
      const apiSearchBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline',
        attrs: { type: 'button' },
        text: 'API 5e'
      });
      apiSearchRow.append(apiQueryIn, apiSearchBtn);

      const apiResultsBox = DomHelper.createElement('div', { className: 'vstack gap-1 mb-2' });
      const renderEquipResults = (): void => {
        DomHelper.clear(apiResultsBox);
        for (const res of this.equipSearchResults.slice(0, 5)) {
          const btn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm text-start xsmall',
            attrs: { type: 'button' },
            text: `${res.name} — ${res.summary}`
          });
          btn.addEventListener('click', () => {
            itemNameIn.value = res.name;
            const rawWeight = res.rawDetails.weight;
            itemWeightIn.value = typeof rawWeight === 'number' ? String(rawWeight) : '0';
            const catObj = res.rawDetails.equipment_category as Record<string, unknown> | undefined;
            if (catObj && typeof catObj.name === 'string') {
              itemCatIn.value = catObj.name;
            }
            itemDescIn.value = res.summary;
            this.equipSearchResults = [];
            renderEquipResults();
          });
          apiResultsBox.appendChild(btn);
        }
      };
      renderEquipResults();

      apiSearchBtn.addEventListener('click', () => {
        void (async () => {
          try {
            apiSearchBtn.disabled = true;
            this.equipSearchResults = await this.api.searchDnd('equipment', apiQueryIn.value);
            renderEquipResults();
          } catch (error) {
            DomHelper.showToast(
              error instanceof Error ? error.message : 'Erro ao consultar equipamentos.',
              'danger'
            );
          } finally {
            apiSearchBtn.disabled = false;
          }
        })();
      });

      const itemForm = DomHelper.createElement('form', { className: 'row g-2 mb-3' });
      itemForm.append(
        this.field('Item', itemNameIn, 'col-12 col-md-6'),
        this.field('Categoria', itemCatIn, 'col-12 col-md-6'),
        this.field('Qtd', itemQtyIn, 'col-6 col-md-4'),
        this.field('Peso (lb)', itemWeightIn, 'col-6 col-md-4'),
        this.field('Descrição', itemDescIn, 'col-12 col-md-4')
      );
      const addCol = DomHelper.createElement('div', { className: 'col-12' });
      addCol.appendChild(
        DomHelper.createElement('button', {
          className: 'btn btn-vtt-gold-outline btn-sm w-100',
          attrs: { type: 'submit' },
          children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Adicionar Item']
        })
      );
      itemForm.appendChild(addCol);

      itemForm.addEventListener('submit', (event) => {
        event.preventDefault();
        void this.handleAddItem({
          characterId: char.id,
          name: itemNameIn.value,
          quantity: Number(itemQtyIn.value),
          weight: Number(itemWeightIn.value),
          category: itemCatIn.value,
          description: itemDescIn.value
        });
      });

      card.append(apiSearchRow, apiResultsBox, itemForm);
    }

    if (items.length === 0) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Nenhum item na mochila.'
        })
      );
    } else {
      const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
      for (const item of items) {
        const itemRow = DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 d-flex justify-content-between align-items-center gap-2',
          children: [
            DomHelper.createElement('div', {
              className: 'min-w-0',
              children: [
                DomHelper.createElement('div', {
                  className: 'small fw-semibold text-truncate',
                  text: `${item.name} (x${item.quantity})`
                }),
                DomHelper.createElement('div', {
                  className: 'xsmall vtt-muted text-truncate',
                  text: `${item.category} • ${item.weight} lb/un${
                    item.description ? ` • ${item.description}` : ''
                  }`
                })
              ]
            })
          ]
        });

        if (canModify) {
          const delBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-danger-outline btn-sm flex-shrink-0',
            attrs: { type: 'button', title: 'Remover item' },
            children: [DomHelper.icon('bi-trash')]
          });
          delBtn.addEventListener('click', () => void this.handleDeleteItem(item.id));
          itemRow.appendChild(delBtn);
        }

        list.appendChild(itemRow);
      }
      card.appendChild(list);
    }

    return card;
  }

  private textInput(value: string, placeholder: string): HTMLInputElement {
    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', placeholder }
    });
    input.value = value;
    return input;
  }

  private numInput(value: number, min: number, max: number): HTMLInputElement {
    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: String(min), max: String(max), step: '1', required: 'true' }
    });
    input.value = String(value);
    return input;
  }

  private field(label: string, control: HTMLElement, colClass: string): HTMLElement {
    const col = DomHelper.createElement('div', { className: colClass });
    col.append(
      DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: label }),
      control
    );
    return col;
  }

  private async selectCharacter(characterId: number): Promise<void> {
    try {
      this.selectedCharacter = await this.api.getCharacter(characterId);
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao abrir ficha.', 'danger');
    }
  }

  private async handleQuickHpAdjust(char: CharacterDTO, delta: number): Promise<void> {
    const nextHp = Math.max(0, Math.min(char.hpMax, char.hpCurrent + delta));
    if (nextHp === char.hpCurrent) {
      return;
    }
    try {
      await this.api.updateCharacter(char.id, {
        campaignId: char.campaignId,
        playerId: char.playerId,
        name: char.name,
        race: char.race,
        characterClass: char.characterClass,
        level: char.level,
        hpCurrent: nextHp,
        hpMax: char.hpMax,
        armorClass: char.armorClass,
        strength: char.strength,
        dexterity: char.dexterity,
        constitution: char.constitution,
        intelligence: char.intelligence,
        wisdom: char.wisdom,
        charisma: char.charisma,
        xp: char.xp,
        notes: char.notes
      });
      if (this.onDataChanged) {
        await this.onDataChanged();
      } else if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao ajustar PV.', 'danger');
    }
  }

  private async handleSaveCharacter(input: CharacterInput): Promise<void> {
    try {
      if (this.editingCharacterId !== null) {
        const updated = await this.api.updateCharacter(this.editingCharacterId, input);
        this.selectedCharacter = updated;
        this.editingCharacterId = null;
        DomHelper.showToast('Personagem atualizado!', 'success');
      } else {
        const created = await this.api.createCharacter(input);
        this.selectedCharacter = created;
        DomHelper.showToast(`Personagem "${created.name}" criado!`, 'success');
      }
      this.showForm = false;
      if (this.onDataChanged) {
        await this.onDataChanged();
      } else if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar ficha.', 'danger');
    }
  }

  private async handleDeleteCharacter(char: CharacterDTO): Promise<void> {
    if (!window.confirm(`Excluir o personagem "${char.name}"?`)) {
      return;
    }
    try {
      await this.api.deleteCharacter(char.id);
      if (this.selectedCharacter?.id === char.id) {
        this.selectedCharacter = null;
      }
      if (this.editingCharacterId === char.id) {
        this.editingCharacterId = null;
        this.showForm = false;
      }
      DomHelper.showToast('Personagem excluído.', 'info');
      if (this.onDataChanged) {
        await this.onDataChanged();
      } else if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir ficha.', 'danger');
    }
  }

  private async handleAddItem(input: {
    characterId: number;
    name: string;
    quantity: number;
    weight: number;
    category: string;
    description: string;
  }): Promise<void> {
    try {
      await this.api.addInventoryItem(input);
      DomHelper.showToast('Item adicionado ao inventário!', 'success');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao adicionar item.', 'danger');
    }
  }

  private async handleDeleteItem(itemId: number): Promise<void> {
    try {
      await this.api.deleteInventoryItem(itemId);
      DomHelper.showToast('Item removido.', 'info');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao remover item.', 'danger');
    }
  }
}
