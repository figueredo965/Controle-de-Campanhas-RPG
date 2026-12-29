import type {
  CharacterDTO,
  DndApiSearchResult,
  InventoryItemDTO,
  InventoryItemInput,
  PlayerDTO,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface InventoryViewState {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
  characters: CharacterDTO[];
  players: PlayerDTO[];
}

/**
 * View dedicada de Inventário dos Personagens:
 * seletor de personagem, carga total vs capacidade (15 × FOR),
 * listagem categorizada, busca de equipamentos D&D 5e e CRUD de itens (RF04, RF08).
 */
export class InventoryView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-inventory');
  private readonly api: ApiClient;
  private readonly onDataChanged?: () => Promise<void>;

  private selectedCharacterId: number | null = null;
  private activeCharacter: CharacterDTO | null = null;
  private categoryFilter = 'ALL';
  private itemSearchTerm = '';
  private equipResults: DndApiSearchResult[] = [];
  private draftItem: Partial<Omit<InventoryItemInput, 'characterId'>> = {};
  private lastState: InventoryViewState | null = null;

  constructor(api: ApiClient, onDataChanged?: () => Promise<void>) {
    this.api = api;
    this.onDataChanged = onDataChanged;
  }

  public setSelectedCharacterId(characterId: number | null): void {
    this.selectedCharacterId = characterId;
    this.categoryFilter = 'ALL';
  }

  public async render(state: InventoryViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Inventário & Carga',
        state.activeCampaignId
          ? `Mesa ativa: ${state.activeCampaignName} • Equipamentos, peso carregado e capacidade.`
          : 'Selecione uma campanha na barra lateral para gerenciar o inventário.',
        'bi-backpack2-fill'
      )
    );

    if (!state.activeCampaignId) {
      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-backpack2',
          'Nenhuma campanha selecionada',
          'Selecione uma campanha para visualizar mochilas e equipamentos dos personagens.'
        )
      );
      return;
    }

    if (state.characters.length === 0) {
      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-person-x',
          'Nenhum personagem na campanha',
          'Crie um personagem no módulo Personagens para começar a gerenciar seu inventário.'
        )
      );
      return;
    }

    if (
      this.selectedCharacterId === null ||
      !state.characters.some((c) => c.id === this.selectedCharacterId)
    ) {
      this.selectedCharacterId = state.characters[0].id;
    }

    try {
      this.activeCharacter = await this.api.getCharacter(this.selectedCharacterId);
    } catch (error) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar inventário do personagem.'
        })
      );
      return;
    }

    const char = this.activeCharacter;
    const canModify = this.canModifyCharacter(char, state);

    this.container.appendChild(this.buildSelectorAndCapacityBar(state.characters, char, canModify));

    const grid = DomHelper.createElement('div', { className: 'row g-4' });
    const listCol = DomHelper.createElement('div', {
      className: canModify ? 'col-12 col-xl-7 vstack gap-3' : 'col-12 vstack gap-3'
    });

    listCol.appendChild(this.buildCategorizedItemsCard(char, canModify));
    grid.appendChild(listCol);

    if (canModify) {
      const formCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-3' });
      formCol.appendChild(this.buildAddItemCard(char));
      formCol.appendChild(this.buildDndEquipmentSearchCard());
      grid.appendChild(formCol);
    }

    this.container.appendChild(grid);
  }

  private canModifyCharacter(char: CharacterDTO, state: InventoryViewState): boolean {
    if (state.currentUser.role === 'DM') {
      return true;
    }
    const player = state.players.find((p) => p.id === char.playerId);
    if (!player) {
      return false;
    }
    return (
      player.userId === state.currentUser.id ||
      (Boolean(player.email) && player.email.toLowerCase() === state.currentUser.email.toLowerCase())
    );
  }

  private buildSelectorAndCapacityBar(
    characters: CharacterDTO[],
    char: CharacterDTO,
    canModify: boolean
  ): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 mb-4' });
    const items = char.items ?? [];
    const itemsWeight = items.reduce((acc, item) => acc + item.weight * item.quantity, 0);
    const coins = char.coins ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };
    const totalCoinsCount = coins.pp + coins.gp + coins.ep + coins.sp + coins.cp;
    const coinsWeight = Number((totalCoinsCount / 50).toFixed(2));
    const totalWeight = itemsWeight + coinsWeight;
    const totalQuantity = items.reduce((acc, item) => acc + item.quantity, 0);
    const carryMult = Math.max(0.5, char.carryMultiplier ?? 1);
    const maxCapacity = Math.max(15, Number((char.strength * 15 * carryMult).toFixed(2)));
    const ratioPercent = (totalWeight / maxCapacity) * 100;
    const isOverloaded = totalWeight > maxCapacity;

    const topRow = DomHelper.createElement('div', {
      className: 'row g-3 align-items-center mb-3'
    });

    const selectCol = DomHelper.createElement('div', { className: 'col-12 col-lg-5' });
    selectCol.appendChild(
      DomHelper.createElement('label', {
        className: 'form-label xsmall vtt-label mb-1',
        text: 'Personagem Selecionado'
      })
    );

    const charSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const c of characters) {
      const opt = DomHelper.createElement('option', {
        text: `${c.name} — ${c.characterClass} Nv ${c.level} (${c.playerName ?? `#${c.playerId}`})`,
        attrs: { value: String(c.id) }
      });
      if (c.id === char.id) {
        opt.selected = true;
      }
      charSelect.appendChild(opt);
    }
    charSelect.addEventListener('change', () => {
      this.selectedCharacterId = Number(charSelect.value);
      this.categoryFilter = 'ALL';
      this.draftItem = {};
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });
    selectCol.appendChild(charSelect);

    const metricsCol = DomHelper.createElement('div', { className: 'col-12 col-lg-7' });
    const metricsRow = DomHelper.createElement('div', { className: 'row g-2' });

    const tiles: Array<[string, string, string]> = [
      ['Peso (Itens+Moedas)', `${totalWeight.toFixed(1)} lb (${coinsWeight.toFixed(1)} moedas)`, 'bi-box-seam'],
      ['Capacidade', `${maxCapacity} lb (FOR ${char.strength}×15×${carryMult})`, 'bi-shield-check'],
      ['Itens na Mochila', `${totalQuantity} un (${items.length} tipos)`, 'bi-list-ul']
    ];

    for (const [label, value, icon] of tiles) {
      const col = DomHelper.createElement('div', { className: 'col-12 col-sm-4' });
      col.appendChild(DomHelper.createStatTile(label, value, icon));
      metricsRow.appendChild(col);
    }
    metricsCol.appendChild(metricsRow);
    topRow.append(selectCol, metricsCol);
    card.appendChild(topRow);

    // Barra visual de carga
    const barHeader = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 xsmall mb-1',
      children: [
        DomHelper.createElement('span', {
          className: isOverloaded ? 'text-danger-vtt fw-semibold' : 'vtt-muted',
          text: isOverloaded
            ? `Sobrecarga! Excedeu ${(totalWeight - maxCapacity).toFixed(1)} lb além da capacidade.`
            : `Ocupação da carga: ${Math.min(100, Math.round(ratioPercent))}% da capacidade máxima`
        }),
        DomHelper.createElement('span', {
          className: canModify ? 'vtt-badge vtt-badge-gold' : 'vtt-badge vtt-badge-neutral',
          text: canModify ? 'Edição liberada' : 'Somente leitura'
        })
      ]
    });

    card.append(
      barHeader,
      DomHelper.createProgressBar(
        ratioPercent,
        isOverloaded ? 'hp' : 'gold',
        `Carga de ${char.name}`
      )
    );

    // Carteira de Moedas (PP/GP/EP/SP/CP) + Multiplicador de Carga (Sprint 4)
    const coinsRow = DomHelper.createElement('form', {
      className: 'row g-2 align-items-end mt-3 pt-3 border-top border-secondary-subtle'
    });
    const coinInputs: Record<'pp' | 'gp' | 'ep' | 'sp' | 'cp', HTMLInputElement> = {
      pp: this.createCoinInput(coins.pp, !canModify),
      gp: this.createCoinInput(coins.gp, !canModify),
      ep: this.createCoinInput(coins.ep, !canModify),
      sp: this.createCoinInput(coins.sp, !canModify),
      cp: this.createCoinInput(coins.cp, !canModify)
    };
    const labels: Array<['pp' | 'gp' | 'ep' | 'sp' | 'cp', string]> = [
      ['pp', 'PP'],
      ['gp', 'GP (PO)'],
      ['ep', 'EP'],
      ['sp', 'SP (PP)'],
      ['cp', 'CP (PC)']
    ];
    for (const [k, label] of labels) {
      coinsRow.appendChild(
        DomHelper.createElement('div', {
          className: 'col-4 col-md-2 col-lg-1',
          children: [
            DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: label }),
            coinInputs[k]
          ]
        })
      );
    }

    const multSel = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['0.5', '0.5× (Minúsc.)'],
      ['1', '1× (Padrão)'],
      ['2', '2× (Grande / Powerful Build)'],
      ['4', '4× (Enorme)']
    ] as const) {
      const o = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if (Number(val) === carryMult) o.selected = true;
      multSel.appendChild(o);
    }
    multSel.disabled = !canModify;
    coinsRow.appendChild(
      DomHelper.createElement('div', {
        className: 'col-8 col-md-4 col-lg-3',
        children: [
          DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: 'Porte / Carga' }),
          multSel
        ]
      })
    );

    if (canModify) {
      const saveCoinsBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm w-100',
        attrs: { type: 'submit' },
        text: 'Salvar Moedas'
      });
      coinsRow.appendChild(
        DomHelper.createElement('div', { className: 'col-12 col-lg-2', children: [saveCoinsBtn] })
      );
      coinsRow.addEventListener('submit', (e) => {
        e.preventDefault();
        void this.handleSaveCoinsAndCarry(char, {
          pp: Math.max(0, Math.floor(Number(coinInputs.pp.value) || 0)),
          gp: Math.max(0, Math.floor(Number(coinInputs.gp.value) || 0)),
          ep: Math.max(0, Math.floor(Number(coinInputs.ep.value) || 0)),
          sp: Math.max(0, Math.floor(Number(coinInputs.sp.value) || 0)),
          cp: Math.max(0, Math.floor(Number(coinInputs.cp.value) || 0))
        }, Number(multSel.value) || 1);
      });
    }

    card.appendChild(coinsRow);
    return card;
  }

  private createCoinInput(value: number, disabled: boolean): HTMLInputElement {
    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', max: '9999999', step: '1' }
    });
    input.value = String(value);
    input.disabled = disabled;
    return input;
  }

  private async handleSaveCoinsAndCarry(
    char: CharacterDTO,
    coins: { pp: number; gp: number; ep: number; sp: number; cp: number },
    carryMultiplier: number
  ): Promise<void> {
    try {
      await this.api.updateCharacter(char.id, {
        ...char,
        coins,
        carryMultiplier
      });
      DomHelper.showToast('Moedas e multiplicador de carga atualizados!', 'success');
      if (this.onDataChanged) await this.onDataChanged();
      else if (this.lastState) await this.render(this.lastState);
    } catch (err) {
      DomHelper.showToast(err instanceof Error ? err.message : 'Erro ao salvar moedas.', 'danger');
    }
  }

  private buildCategorizedItemsCard(char: CharacterDTO, canModify: boolean): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });
    const items = char.items ?? [];
    const categories = Array.from(new Set(items.map((i) => i.category || 'Geral'))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-grid-3x3-gap-fill'), `Mochila de ${char.name}`]
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-neutral',
            text: `${items.length} registro(s)`
          })
        ]
      })
    );

    if (items.length === 0) {
      card.appendChild(
        DomHelper.createEmptyState(
          'bi-bag-x',
          'Mochila vazia',
          canModify
            ? 'Adicione itens manualmente ao lado ou pesquise equipamentos oficiais na API D&D 5e.'
            : 'Este personagem ainda não possui itens registrados.'
        )
      );
      return card;
    }

    // Barra de filtro por categoria e busca textual
    const filterRow = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap align-items-center justify-content-between gap-2 mb-3'
    });

    const catSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    catSelect.style.maxWidth = '210px';
    catSelect.appendChild(
      DomHelper.createElement('option', { text: 'Todas as categorias', attrs: { value: 'ALL' } })
    );
    for (const cat of categories) {
      const opt = DomHelper.createElement('option', { text: cat, attrs: { value: cat } });
      if (this.categoryFilter === cat) {
        opt.selected = true;
      }
      catSelect.appendChild(opt);
    }
    catSelect.addEventListener('change', () => {
      this.categoryFilter = catSelect.value;
      const host = card.querySelector('#inventory-groups-host');
      if (host) {
        host.replaceWith(this.buildItemsGroupsHost(items, canModify));
      }
    });

    const searchIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'search', placeholder: 'Filtrar itens...' }
    });
    searchIn.style.maxWidth = '230px';
    searchIn.value = this.itemSearchTerm;
    searchIn.addEventListener('input', () => {
      this.itemSearchTerm = searchIn.value;
      const host = card.querySelector('#inventory-groups-host');
      if (host) {
        host.replaceWith(this.buildItemsGroupsHost(items, canModify));
      }
    });

    filterRow.append(catSelect, searchIn);
    card.appendChild(filterRow);
    card.appendChild(this.buildItemsGroupsHost(items, canModify));
    return card;
  }

  private buildItemsGroupsHost(items: InventoryItemDTO[], canModify: boolean): HTMLElement {
    const host = DomHelper.createElement('div', {
      className: 'vstack gap-3',
      attrs: { id: 'inventory-groups-host' }
    });

    const term = this.itemSearchTerm.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const cat = item.category || 'Geral';
      if (this.categoryFilter !== 'ALL' && cat !== this.categoryFilter) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        item.name.toLowerCase().includes(term) ||
        cat.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term)
      );
    });

    if (filtered.length === 0) {
      host.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-muted small mb-0',
          text: 'Nenhum item encontrado com os filtros aplicados.'
        })
      );
      return host;
    }

    const grouped = new Map<string, InventoryItemDTO[]>();
    for (const item of filtered) {
      const cat = item.category || 'Geral';
      const current = grouped.get(cat) ?? [];
      current.push(item);
      grouped.set(cat, current);
    }

    const sortedCategories = Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    for (const category of sortedCategories) {
      const groupItems = grouped.get(category) ?? [];
      const groupWeight = groupItems.reduce((sum, i) => sum + i.weight * i.quantity, 0);

      const groupBox = DomHelper.createElement('div', { className: 'vstack gap-2' });
      groupBox.appendChild(
        DomHelper.createElement('div', {
          className: 'd-flex justify-content-between align-items-center pb-1 border-bottom border-secondary-subtle',
          children: [
            DomHelper.createElement('span', {
              className: 'xsmall text-uppercase fw-bold text-gold',
              text: category
            }),
            DomHelper.createElement('span', {
              className: 'xsmall vtt-muted',
              text: `${groupItems.length} item(ns) • ${groupWeight.toFixed(1)} lb`
            })
          ]
        })
      );

      for (const item of groupItems) {
        const totalItemWeight = (item.weight * item.quantity).toFixed(1);
        const row = DomHelper.createElement('div', {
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
                  text: `${item.weight} lb/un • Total: ${totalItemWeight} lb${
                    item.description ? ` • ${item.description}` : ''
                  }`
                })
              ]
            })
          ]
        });

        if (canModify) {
          const btnGroup = DomHelper.createElement('div', { className: 'd-flex gap-1 flex-shrink-0' });

          const eqBtn = DomHelper.createElement('button', {
            className: `btn btn-sm py-0 px-2 xsmall ${item.equipped ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
            attrs: { type: 'button', title: item.equipped ? 'Desequipar item' : 'Equipar item' },
            text: item.equipped ? 'Equip.' : 'Usar'
          });
          eqBtn.addEventListener('click', () => {
            void this.handleUpdateItem(item, { ...item, equipped: !item.equipped });
          });

          const plusBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall',
            attrs: { type: 'button', title: 'Adicionar +1 unidade' },
            text: '+1'
          });
          plusBtn.addEventListener('click', () => {
            void this.handleUpdateItem(item, { ...item, quantity: item.quantity + 1 });
          });

          const delBtn = DomHelper.createElement('button', {
            className: 'btn btn-vtt-danger-outline btn-sm flex-shrink-0',
            attrs: { type: 'button', title: 'Remover item' },
            children: [DomHelper.icon('bi-trash')]
          });
          delBtn.addEventListener('click', () => void this.handleDeleteItem(item));

          btnGroup.append(eqBtn, plusBtn, delBtn);
          row.appendChild(btnGroup);
        }

        groupBox.appendChild(row);
      }

      host.appendChild(groupBox);
    }

    return host;
  }

  private buildAddItemCard(char: CharacterDTO): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-plus-circle'), 'Adicionar Item']
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2' });

    const nameIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', required: 'true', maxlength: '120', placeholder: 'Ex.: Espada Longa' }
    });
    nameIn.value = this.draftItem.name ?? '';

    const catIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', maxlength: '60', placeholder: 'Arma, Armadura, Poção, Geral...' }
    });
    catIn.value = this.draftItem.category ?? 'Equipamento';

    const qtyIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '1', max: '999', step: '1', required: 'true' }
    });
    qtyIn.value = String(this.draftItem.quantity ?? 1);

    const weightIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', max: '5000', step: '0.1', required: 'true' }
    });
    weightIn.value = String(this.draftItem.weight ?? 1);

    const descIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'text', maxlength: '500', placeholder: 'Dano, propriedades ou notas do item' }
    });
    descIn.value = this.draftItem.description ?? '';

    const wrap = (label: string, el: HTMLElement, colClass: string): HTMLElement => {
      const col = DomHelper.createElement('div', { className: colClass });
      col.append(
        DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: label }),
        el
      );
      return col;
    };

    form.append(
      wrap('Nome do Item', nameIn, 'col-12 col-md-7'),
      wrap('Categoria', catIn, 'col-12 col-md-5'),
      wrap('Quantidade', qtyIn, 'col-6'),
      wrap('Peso unitário (lb)', weightIn, 'col-6'),
      wrap('Descrição', descIn, 'col-12')
    );

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2 mt-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm flex-grow-1',
        attrs: { type: 'submit' },
        children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Adicionar à Mochila']
      })
    );
    if (this.draftItem.name) {
      const clearBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button' },
        text: 'Limpar'
      });
      clearBtn.addEventListener('click', () => {
        this.draftItem = {};
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      btns.appendChild(clearBtn);
    }
    form.appendChild(btns);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleAddItem({
        characterId: char.id,
        name: nameIn.value,
        category: catIn.value || 'Geral',
        quantity: Number(qtyIn.value),
        weight: Number(weightIn.value),
        description: descIn.value
      });
    });

    card.appendChild(form);
    return card;
  }

  private buildDndEquipmentSearchCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-search'), 'Equipamentos D&D 5e (API)']
          })
        ]
      })
    );

    const searchForm = DomHelper.createElement('form', { className: 'input-group input-group-sm mb-3' });
    const queryIn = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: { type: 'text', placeholder: 'Ex.: longsword, shield, rope, backpack...' }
    });
    const searchBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline',
      attrs: { type: 'submit' },
      text: 'Buscar'
    });
    searchForm.append(queryIn, searchBtn);
    card.appendChild(searchForm);

    searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          searchBtn.disabled = true;
          this.equipResults = await this.api.searchDnd('equipment', queryIn.value);
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Erro ao consultar equipamentos D&D 5e.',
            'danger'
          );
        } finally {
          searchBtn.disabled = false;
        }
      })();
    });

    if (this.equipResults.length === 0) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Busque itens em inglês na API oficial para preencher nome, categoria e peso automaticamente.'
        })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const res of this.equipResults.slice(0, 6)) {
      const raw = res.rawDetails;
      const catObj = raw.equipment_category as Record<string, unknown> | undefined;
      const catName = typeof catObj?.name === 'string' ? catObj.name : 'Equipamento';
      const weight = typeof raw.weight === 'number' ? raw.weight : 1;

      const btn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm text-start',
        attrs: { type: 'button' },
        children: [
          DomHelper.createElement('div', { className: 'fw-semibold small', text: res.name }),
          DomHelper.createElement('div', {
            className: 'xsmall vtt-muted text-truncate',
            text: `${catName} • ${weight} lb • ${res.summary}`
          })
        ]
      });
      btn.addEventListener('click', () => {
        this.draftItem = {
          name: res.name,
          category: catName,
          quantity: 1,
          weight,
          description: res.summary.slice(0, 240)
        };
        DomHelper.showToast(`"${res.name}" carregado no formulário de item!`, 'info');
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      list.appendChild(btn);
    }

    card.appendChild(list);
    return card;
  }

  private async handleAddItem(input: InventoryItemInput): Promise<void> {
    try {
      await this.api.addInventoryItem(input);
      this.draftItem = {};
      DomHelper.showToast('Item adicionado ao inventário!', 'success');
      if (this.onDataChanged) {
        await this.onDataChanged();
      } else if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao adicionar item.', 'danger');
    }
  }

  private async handleUpdateItem(
    item: InventoryItemDTO,
    input: InventoryItemInput
  ): Promise<void> {
    try {
      await this.api.updateInventoryItem(item.id, input);
      if (this.onDataChanged) {
        await this.onDataChanged();
      } else if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao atualizar item.', 'danger');
    }
  }

  private async handleDeleteItem(item: InventoryItemDTO): Promise<void> {
    try {
      await this.api.deleteInventoryItem(item.id);
      DomHelper.showToast(`"${item.name}" removido da mochila.`, 'info');
      if (this.onDataChanged) {
        await this.onDataChanged();
      } else if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao remover item.', 'danger');
    }
  }
}
