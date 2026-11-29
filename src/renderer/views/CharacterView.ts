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
 * View de Personagens e Inventário de Itens (RF03 e RF04).
 */
export class CharacterView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-characters');
  private readonly api: ApiClient;

  private characters: CharacterDTO[] = [];
  private selectedCharacter: CharacterDTO | null = null;
  private editingCharacterId: number | null = null;
  private lastState: CharacterViewState | null = null;
  private equipSearchResults: DndApiSearchResult[] = [];

  constructor(api: ApiClient) {
    this.api = api;
  }

  public async render(state: CharacterViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const header = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center mb-4 gap-2',
      children: [
        DomHelper.createElement('div', {
          children: [
            DomHelper.createElement('h2', {
              className: 'h4 fw-bold text-gold mb-1',
              text: 'Personagens & Inventário'
            }),
            DomHelper.createElement('p', {
              className: 'text-secondary small mb-0',
              text: state.activeCampaignId
                ? `Campanha ativa: ${state.activeCampaignName}`
                : 'Selecione uma campanha na barra lateral para gerenciar as fichas.'
            })
          ]
        })
      ]
    });
    this.container.appendChild(header);

    if (!state.activeCampaignId) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-secondary small',
          text: 'Nenhuma campanha selecionada. Crie ou selecione uma campanha em "Campanhas & Grupos".'
        })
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
          className: 'alert alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar personagens.'
        })
      );
      return;
    }

    const row = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-7 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-4' });

    leftCol.appendChild(this.buildCharacterListCard(state));
    leftCol.appendChild(this.buildCharacterFormCard(state));

    rightCol.appendChild(this.buildCharacterSheetAndInventoryCard(state));

    row.append(leftCol, rightCol);
    this.container.appendChild(row);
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
      (Boolean(player.email) &&
        player.email.toLowerCase() === state.currentUser.email.toLowerCase())
    );
  }

  private buildCharacterListCard(state: CharacterViewState): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-person-badge', 'me-2 text-warning'), 'Fichas da Campanha']
      })
    );

    if (this.characters.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-secondary mb-0 small',
          text: 'Nenhum personagem cadastrado nesta campanha.'
        })
      );
      card.appendChild(body);
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const char of this.characters) {
      const isSelected = this.selectedCharacter?.id === char.id;
      const expectedLevel = DomHelper.getLevelFromXp(char.xp);
      const profBonus = DomHelper.getProficiencyBonus(char.level);
      const canEdit = this.canModifyCharacter(char, state);

      const box = DomHelper.createElement('div', {
        className: `p-3 rpg-subcard ${isSelected ? 'border-warning' : ''}`
      });

      const top = DomHelper.createElement('div', {
        className: 'd-flex flex-wrap justify-content-between align-items-start gap-2 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', { className: 'fw-bold text-light', text: char.name }),
              DomHelper.createElement('div', {
                className: 'small text-secondary',
                text: `${char.race} • ${char.characterClass} • Nível ${char.level} • Jogador: ${
                  char.playerName ?? `#${char.playerId}`
                }`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'd-flex flex-wrap gap-1',
            children: [
              DomHelper.createElement('span', {
                className: 'badge text-bg-danger',
                text: `PV ${char.hpCurrent}/${char.hpMax}`
              }),
              DomHelper.createElement('span', {
                className: 'badge text-bg-primary',
                text: `CA ${char.armorClass}`
              }),
              DomHelper.createElement('span', {
                className: 'badge text-bg-dark border border-secondary',
                text: `Prof +${profBonus}`
              }),
              expectedLevel > char.level
                ? DomHelper.createElement('span', {
                    className: 'badge text-bg-warning',
                    text: `XP p/ Nível ${expectedLevel}!`
                  })
                : null
            ]
          })
        ]
      });

      const statsGrid = DomHelper.createElement('div', { className: 'row g-2 mb-3' });
      const abilities: Array<[string, number]> = [
        ['FOR', char.strength],
        ['DES', char.dexterity],
        ['CON', char.constitution],
        ['INT', char.intelligence],
        ['SAB', char.wisdom],
        ['CAR', char.charisma]
      ];
      for (const [label, score] of abilities) {
        const col = DomHelper.createElement('div', { className: 'col-4 col-sm-2' });
        col.appendChild(
          DomHelper.createElement('div', {
            className: 'ability-box',
            children: [
              DomHelper.createElement('div', { className: 'ability-label', text: label }),
              DomHelper.createElement('div', {
                className: 'ability-mod',
                text: DomHelper.formatModifier(score)
              }),
              DomHelper.createElement('div', { className: 'ability-score', text: String(score) })
            ]
          })
        );
        statsGrid.appendChild(col);
      }

      const actions = DomHelper.createElement('div', {
        className: 'd-flex flex-wrap justify-content-between align-items-center gap-2',
        children: [
          DomHelper.createElement('span', {
            className: 'small text-secondary',
            text: `XP acumulado: ${char.xp.toLocaleString('pt-BR')}`
          })
        ]
      });

      const btnGroup = DomHelper.createElement('div', { className: 'd-flex gap-2' });
      const sheetBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${isSelected ? 'btn-warning' : 'btn-outline-warning'}`,
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-backpack', 'me-1'), 'Ficha & Inventário']
      });
      sheetBtn.addEventListener('click', () => void this.selectCharacter(char.id));
      btnGroup.appendChild(sheetBtn);

      if (canEdit) {
        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-sm btn-outline-light',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-pencil')]
        });
        editBtn.addEventListener('click', () => {
          this.editingCharacterId = char.id;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-sm btn-outline-danger',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-trash')]
        });
        delBtn.addEventListener('click', () => void this.handleDeleteCharacter(char));
        btnGroup.append(editBtn, delBtn);
      }

      actions.appendChild(btnGroup);
      box.append(top, statsGrid, actions);
      list.appendChild(box);
    }

    body.appendChild(list);
    card.appendChild(body);
    return card;
  }

  private buildCharacterFormCard(state: CharacterViewState): HTMLElement {
    const editing =
      this.editingCharacterId !== null
        ? this.characters.find((c) => c.id === this.editingCharacterId) ?? null
        : null;

    const selectablePlayers =
      state.currentUser.role === 'DM'
        ? state.players
        : state.players.filter(
            (p) =>
              p.userId === state.currentUser.id ||
              (Boolean(p.email) && p.email.toLowerCase() === state.currentUser.email.toLowerCase())
          );

    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        text: editing ? `Editar Personagem: ${editing.name}` : 'Novo Personagem'
      })
    );

    if (selectablePlayers.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-warning small mb-0',
          text: 'Cadastre um jogador (ou vincule seu e-mail em Campanhas & Grupos) antes de criar um personagem.'
        })
      );
      card.appendChild(body);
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
      attrs: { rows: '2', maxlength: '3000', placeholder: 'Antecedente, magias preparadas, traços...' }
    });
    notesIn.value = editing?.notes ?? '';

    form.append(
      this.field('Jogador', playerSelect, 'col-12 col-md-6'),
      this.field('Nome do Personagem', nameIn, 'col-12 col-md-6'),
      this.field('Raça', raceIn, 'col-6 col-md-4'),
      this.field('Classe', classIn, 'col-6 col-md-4'),
      this.field('Nível', levelIn, 'col-4 col-md-2'),
      this.field('CA', acIn, 'col-4 col-md-2'),
      this.field('PV Atual', hpCurIn, 'col-4 col-md-4'),
      this.field('PV Máximo', hpMaxIn, 'col-6 col-md-4'),
      this.field('XP', xpIn, 'col-6 col-md-4'),
      this.field('FOR', strIn, 'col-4 col-md-2'),
      this.field('DES', dexIn, 'col-4 col-md-2'),
      this.field('CON', conIn, 'col-4 col-md-2'),
      this.field('INT', intIn, 'col-4 col-md-2'),
      this.field('SAB', wisIn, 'col-4 col-md-2'),
      this.field('CAR', chaIn, 'col-4 col-md-2'),
      this.field('Notas da Ficha', notesIn, 'col-12')
    );

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2 mt-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-warning btn-sm fw-semibold',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Ficha' : 'Criar Personagem'
      })
    );
    if (editing) {
      const cancel = DomHelper.createElement('button', {
        className: 'btn btn-outline-secondary btn-sm',
        attrs: { type: 'button' },
        text: 'Cancelar'
      });
      cancel.addEventListener('click', () => {
        this.editingCharacterId = null;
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

    body.appendChild(form);
    card.appendChild(body);
    return card;
  }

  private buildCharacterSheetAndInventoryCard(state: CharacterViewState): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        children: [DomHelper.icon('bi-backpack-fill', 'me-2 text-warning'), 'Inventário & Detalhes']
      })
    );

    if (!this.selectedCharacter) {
      body.appendChild(
        DomHelper.createElement('p', {
          className: 'small text-secondary mb-0',
          text: 'Clique em "Ficha & Inventário" em um personagem para gerenciar seus itens.'
        })
      );
      card.appendChild(body);
      return card;
    }

    const char = this.selectedCharacter;
    const items = char.items ?? [];
    const totalWeight = items.reduce((acc, item) => acc + item.quantity * item.weight, 0);
    const canModify = this.canModifyCharacter(char, state);

    body.appendChild(
      DomHelper.createElement('div', {
        className: 'p-2 rpg-subcard mb-3',
        children: [
          DomHelper.createElement('div', { className: 'fw-bold text-gold', text: char.name }),
          DomHelper.createElement('div', {
            className: 'small text-secondary',
            text: `Peso total carregado: ${totalWeight.toFixed(2)} lb | Capacidade (15x FOR): ${
              char.strength * 15
            } lb`
          }),
          char.notes
            ? DomHelper.createElement('div', {
                className: 'small text-light mt-1 rpg-pre',
                text: char.notes
              })
            : null
        ]
      })
    );

    if (canModify) {
      // Formulário para adicionar item
      const itemNameIn = this.textInput('', 'Nome do item (ex.: Espada Longa)');
      const itemQtyIn = this.numInput(1, 1, 99999);
      const itemWeightIn = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: { type: 'number', min: '0', max: '99999', step: '0.1', required: 'true' }
      });
      itemWeightIn.value = '1';
      const itemCatIn = this.textInput('Equipamento', 'Categoria (Arma, Poção...)');
      const itemDescIn = this.textInput('', 'Descrição / bônus');
      itemDescIn.required = false;

      // Busca rápida na API D&D 5e (equipments)
      const apiSearchRow = DomHelper.createElement('div', { className: 'input-group input-group-sm mb-2' });
      const apiQueryIn = DomHelper.createElement('input', {
        className: 'form-control',
        attrs: { type: 'text', placeholder: 'Buscar equipamento D&D 5e (ex.: longsword)...' }
      });
      const apiSearchBtn = DomHelper.createElement('button', {
        className: 'btn btn-outline-info',
        attrs: { type: 'button' },
        text: 'Buscar API'
      });
      apiSearchRow.append(apiQueryIn, apiSearchBtn);

      const apiResultsBox = DomHelper.createElement('div', { className: 'vstack gap-1 mb-3' });
      const renderEquipResults = (): void => {
        DomHelper.clear(apiResultsBox);
        for (const res of this.equipSearchResults.slice(0, 5)) {
          const btn = DomHelper.createElement('button', {
            className: 'btn btn-sm btn-outline-secondary text-start',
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
          className: 'btn btn-outline-warning btn-sm w-100 fw-semibold',
          attrs: { type: 'submit' },
          children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Adicionar ao Inventário']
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

      body.append(apiSearchRow, apiResultsBox, itemForm);
    }

    if (items.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'small text-secondary',
          text: 'Mochila vazia.'
        })
      );
    } else {
      const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
      for (const item of items) {
        const itemRow = DomHelper.createElement('div', {
          className: 'd-flex justify-content-between align-items-center p-2 rpg-subcard',
          children: [
            DomHelper.createElement('div', {
              children: [
                DomHelper.createElement('div', {
                  className: 'fw-semibold small',
                  text: `${item.name} (x${item.quantity})`
                }),
                DomHelper.createElement('div', {
                  className: 'text-secondary small',
                  text: `${item.category} • ${item.weight} lb/un${
                    item.description ? ` • ${item.description}` : ''
                  }`
                })
              ]
            })
          ]
        });

        if (state.currentUser.role === 'DM') {
          const delItemBtn = DomHelper.createElement('button', {
            className: 'btn btn-outline-danger btn-sm',
            attrs: { type: 'button', title: 'Remover item' },
            children: [DomHelper.icon('bi-trash')]
          });
          delItemBtn.addEventListener('click', () => void this.handleDeleteItem(item.id));
          itemRow.appendChild(delItemBtn);
        }

        list.appendChild(itemRow);
      }
      body.appendChild(list);
    }

    card.appendChild(body);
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
      DomHelper.createElement('label', { className: 'form-label small mb-1', text: label }),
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
      if (this.lastState) {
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
      }
      DomHelper.showToast('Personagem excluído.', 'info');
      if (this.lastState) {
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
