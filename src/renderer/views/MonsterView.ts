import type {
  DndApiSearchResult,
  EntityType,
  MonsterNpcDTO,
  MonsterNpcInput,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface MonsterViewState {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
}

/**
 * View de Monstros e NPCs com visual de statblock D&D 5e, filtro + busca,
 * formulário sob demanda, importação via API D&D 5e e tradução EN→PT-BR (RF07, RF08 e RF09).
 */
export class MonsterView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-monsters');
  private readonly api: ApiClient;

  private monsters: MonsterNpcDTO[] = [];
  private filterType: 'ALL' | EntityType = 'ALL';
  private searchTerm = '';
  private showForm = false;
  private editingMonsterId: number | null = null;
  private importDraft: Partial<MonsterNpcInput> | null = null;
  private apiSuggestions: DndApiSearchResult[] = [];
  private lastState: MonsterViewState | null = null;

  constructor(api: ApiClient) {
    this.api = api;
  }

  public async render(state: MonsterViewState): Promise<void> {
    this.lastState = state;
    DomHelper.clear(this.container);

    const isDm = state.currentUser.role === 'DM';
    const isFormOpen = this.showForm || this.editingMonsterId !== null || this.importDraft !== null;
    const actions: HTMLElement[] = [];

    if (isDm && state.activeCampaignId) {
      const toggleBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [
          DomHelper.icon(isFormOpen ? 'bi-x-lg' : 'bi-plus-lg', 'me-1'),
          isFormOpen ? 'Fechar Formulário' : 'Novo Monstro / NPC'
        ]
      });
      toggleBtn.addEventListener('click', () => {
        if (isFormOpen) {
          this.showForm = false;
          this.editingMonsterId = null;
          this.importDraft = null;
          this.apiSuggestions = [];
        } else {
          this.showForm = true;
        }
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      actions.push(toggleBtn);
    }

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Bestiário de Monstros & NPCs',
        state.activeCampaignId
          ? isDm
            ? `Mesa ativa: ${state.activeCampaignName} • Statblocks de combate, importação 5e e tradução.`
            : `Mesa ativa: ${state.activeCampaignName} • Consulta de criaturas e NPCs da aventura.`
          : 'Selecione uma campanha na barra lateral para acessar o bestiário.',
        'bi-shield-shaded',
        actions
      )
    );

    if (!state.activeCampaignId) {
      this.container.appendChild(
        DomHelper.createEmptyState(
          'bi-shield-shaded',
          'Nenhuma campanha selecionada',
          'Selecione ou crie uma campanha para consultar monstros e NPCs da mesa.'
        )
      );
      return;
    }

    try {
      this.monsters = await this.api.listMonstersByCampaign(state.activeCampaignId);
    } catch (error) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar bestiário.'
        })
      );
      return;
    }

    if (isDm && isFormOpen) {
      const formGrid = DomHelper.createElement('div', { className: 'row g-4 mb-4' });
      const importCol = DomHelper.createElement('div', { className: 'col-12 col-xl-4' });
      const formCol = DomHelper.createElement('div', { className: 'col-12 col-xl-8' });
      importCol.appendChild(this.buildApiImportCard());
      formCol.appendChild(this.buildMonsterFormCard(state.activeCampaignId));
      formGrid.append(importCol, formCol);
      this.container.appendChild(formGrid);
    }

    this.container.appendChild(this.buildFilterBar(isDm));
    this.container.appendChild(this.buildMonsterListHost(isDm));
  }

  private buildFilterBar(isDm: boolean): HTMLElement {
    const bar = DomHelper.createElement('div', {
      className: 'vtt-card p-2 px-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2'
    });

    const leftControls = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap align-items-center gap-2 flex-grow-1'
    });

    const filterGroup = DomHelper.createElement('div', { className: 'btn-group btn-group-sm' });
    for (const [val, label] of [
      ['ALL', 'Todos'],
      ['MONSTER', 'Monstros'],
      ['NPC', 'NPCs']
    ] as const) {
      const btn = DomHelper.createElement('button', {
        className: `btn ${this.filterType === val ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
        attrs: { type: 'button' },
        text: label
      });
      btn.addEventListener('click', () => {
        this.filterType = val;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      filterGroup.appendChild(btn);
    }

    const searchIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'search',
        placeholder: 'Buscar por nome, tipo de criatura, tendência ou ND...'
      }
    });
    searchIn.style.maxWidth = '320px';
    searchIn.value = this.searchTerm;
    searchIn.addEventListener('input', () => {
      this.searchTerm = searchIn.value;
      const host = this.container.querySelector('#monster-cards-host');
      if (host) {
        host.replaceWith(this.buildMonsterListHost(isDm));
      }
      const badge = this.container.querySelector('#monster-count-badge');
      if (badge) {
        badge.textContent = `${this.getFilteredMonsters().length} de ${this.monsters.length}`;
      }
    });

    leftControls.append(filterGroup, searchIn);

    const countBadge = DomHelper.createElement('span', {
      className: 'vtt-badge vtt-badge-neutral',
      attrs: { id: 'monster-count-badge' },
      text: `${this.getFilteredMonsters().length} de ${this.monsters.length}`
    });

    bar.append(leftControls, countBadge);
    return bar;
  }

  private getFilteredMonsters(): MonsterNpcDTO[] {
    const term = this.searchTerm.trim().toLowerCase();
    return this.monsters.filter((m) => {
      if (this.filterType !== 'ALL' && m.entityType !== this.filterType) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        m.name.toLowerCase().includes(term) ||
        m.creatureType.toLowerCase().includes(term) ||
        m.alignment.toLowerCase().includes(term) ||
        m.challengeRating.toLowerCase().includes(term) ||
        m.size.toLowerCase().includes(term)
      );
    });
  }

  private buildMonsterListHost(isDm: boolean): HTMLElement {
    const host = DomHelper.createElement('div', {
      attrs: { id: 'monster-cards-host' }
    });

    const visible = this.getFilteredMonsters();
    if (visible.length === 0) {
      const actionEl =
        isDm && this.monsters.length === 0
          ? (() => {
              const btn = DomHelper.createElement('button', {
                className: 'btn btn-vtt-gold btn-sm',
                attrs: { type: 'button' },
                children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Cadastrar Primeira Criatura']
              });
              btn.addEventListener('click', () => {
                this.showForm = true;
                if (this.lastState) {
                  void this.render(this.lastState);
                }
              });
              return btn;
            })()
          : undefined;

      host.appendChild(
        DomHelper.createEmptyState(
          'bi-shield-exclamation',
          this.monsters.length === 0
            ? 'Bestiário vazio nesta campanha'
            : 'Nenhuma criatura encontrada no filtro',
          this.monsters.length === 0
            ? isDm
              ? 'Adicione monstros ou NPCs manualmente ou importe direto da API D&D 5e.'
              : 'O Mestre ainda não publicou criaturas ou NPCs nesta campanha.'
            : 'Ajuste o tipo ou o termo de busca para visualizar mais registros.',
          actionEl
        )
      );
      return host;
    }

    const grid = DomHelper.createElement('div', { className: 'row g-3' });
    for (const m of visible) {
      const col = DomHelper.createElement('div', { className: 'col-12 col-xxl-6' });
      col.appendChild(this.buildStatblockCard(m, isDm));
      grid.appendChild(col);
    }

    host.appendChild(grid);
    return host;
  }

  private buildStatblockCard(m: MonsterNpcDTO, isDm: boolean): HTMLElement {
    const isNpc = m.entityType === 'NPC';
    const card = DomHelper.createElement('article', {
      className: `vtt-statblock h-100 d-flex flex-column ${isNpc ? 'is-npc' : ''}`
    });

    // Cabeçalho do Statblock
    const header = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-start gap-2',
      children: [
        DomHelper.createElement('div', {
          className: 'min-w-0',
          children: [
            DomHelper.createElement('h3', {
              className: 'h5 vtt-title text-gold mb-0',
              text: m.name
            }),
            DomHelper.createElement('div', {
              className: 'xsmall vtt-muted fst-italic',
              text: `${m.size} ${m.creatureType}${m.alignment ? `, ${m.alignment}` : ''}`
            })
          ]
        }),
        DomHelper.createElement('div', {
          className: 'd-flex flex-wrap gap-1 flex-shrink-0',
          children: [
            DomHelper.createElement('span', {
              className: isNpc ? 'vtt-badge vtt-badge-gold' : 'vtt-badge vtt-badge-danger',
              text: isNpc ? 'NPC' : 'MONSTRO'
            }),
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-neutral',
              text: `ND ${m.challengeRating}`
            })
          ]
        })
      ]
    });

    card.appendChild(header);
    card.appendChild(DomHelper.createElement('hr', { className: 'vtt-statblock-divider' }));

    // Linha de Combate (CA, PV, Dados de Vida, Deslocamento)
    const vitals = DomHelper.createElement('div', {
      className: 'row g-2 small',
      children: [
        this.statLine('Classe de Armadura', String(m.armorClass), 'col-6 col-sm-4'),
        this.statLine('Pontos de Vida', `${m.hitPoints} (${m.hitDice || '—'})`, 'col-6 col-sm-4'),
        this.statLine('Deslocamento', m.speed || '30 ft.', 'col-12 col-sm-4')
      ]
    });
    card.appendChild(vitals);
    card.appendChild(DomHelper.createElement('hr', { className: 'vtt-statblock-divider' }));

    // Grid de Atributos e Modificadores
    card.appendChild(DomHelper.createAbilityGrid(m));
    card.appendChild(DomHelper.createElement('hr', { className: 'vtt-statblock-divider' }));

    // Ações e Habilidades
    const actionsSection = DomHelper.createElement('div', { className: 'mb-2 flex-grow-1' });
    actionsSection.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall text-uppercase fw-bold text-gold mb-1',
        text: 'Ações & Habilidades'
      })
    );
    actionsSection.appendChild(
      DomHelper.createElement('p', {
        className: 'small rpg-pre mb-0',
        text: m.actionsSummary || 'Nenhuma ação especial registrada.'
      })
    );
    card.appendChild(actionsSection);

    if (m.notes) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 mt-2 xsmall vtt-muted',
          children: [
            DomHelper.createElement('strong', { className: 'text-light me-1', text: 'Notas:' }),
            m.notes
          ]
        })
      );
    }

    if (isDm) {
      const footer = DomHelper.createElement('div', {
        className: 'd-flex justify-content-end gap-2 mt-3 pt-2 border-top border-secondary-subtle'
      });

      const editBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
      });
      editBtn.addEventListener('click', () => {
        this.editingMonsterId = m.id;
        this.importDraft = null;
        this.showForm = true;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });

      const delBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-trash', 'me-1'), 'Excluir']
      });
      delBtn.addEventListener('click', () => void this.handleDeleteMonster(m));

      footer.append(editBtn, delBtn);
      card.appendChild(footer);
    }

    return card;
  }

  private statLine(label: string, value: string, colClass: string): HTMLElement {
    return DomHelper.createElement('div', {
      className: colClass,
      children: [
        DomHelper.createElement('div', { className: 'xsmall vtt-muted', text: label }),
        DomHelper.createElement('div', { className: 'fw-semibold', text: value })
      ]
    });
  }

  private buildApiImportCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 h-100' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-cloud-download'), 'Importar da API D&D 5e']
          })
        ]
      })
    );

    card.appendChild(
      DomHelper.createElement('p', {
        className: 'xsmall vtt-muted mb-2',
        text: 'Busque monstros oficiais em inglês (ex.: goblin, adult-red-dragon, owlbear) para preencher o statblock.'
      })
    );

    const searchForm = DomHelper.createElement('form', { className: 'input-group input-group-sm mb-3' });
    const queryIn = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: { type: 'text', placeholder: 'Ex.: goblin, dragon, skeleton...' }
    });
    const searchBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold',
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
          this.apiSuggestions = await this.api.searchDnd('monsters', queryIn.value);
          if (this.lastState) {
            await this.render(this.lastState);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro na API D&D 5e.', 'danger');
        } finally {
          searchBtn.disabled = false;
        }
      })();
    });

    if (this.apiSuggestions.length > 0) {
      const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
      for (const item of this.apiSuggestions.slice(0, 6)) {
        const btn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm text-start',
          attrs: { type: 'button' },
          children: [
            DomHelper.createElement('div', { className: 'fw-semibold small', text: item.name }),
            DomHelper.createElement('div', { className: 'xsmall vtt-muted text-truncate', text: item.summary })
          ]
        });
        btn.addEventListener('click', () => this.applyApiMonsterToDraft(item));
        list.appendChild(btn);
      }
      card.appendChild(list);
    } else {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Os resultados aparecerão aqui para importação com um clique.'
        })
      );
    }

    return card;
  }

  private applyApiMonsterToDraft(item: DndApiSearchResult): void {
    const raw = item.rawDetails;
    const acField = raw.armor_class;
    let ac = 10;
    if (typeof acField === 'number') {
      ac = acField;
    } else if (
      Array.isArray(acField) &&
      acField[0] &&
      typeof (acField[0] as Record<string, unknown>).value === 'number'
    ) {
      ac = Number((acField[0] as Record<string, unknown>).value);
    }

    const speedObj = (raw.speed ?? {}) as Record<string, unknown>;
    const speedParts = Object.entries(speedObj).map(([k, v]) => `${k}: ${String(v)}`);

    const actions = Array.isArray(raw.actions) ? raw.actions : [];
    const actionsText = actions
      .slice(0, 5)
      .map((a) => {
        const act = a as Record<string, unknown>;
        return `${String(act.name ?? 'Ação')}: ${String(act.desc ?? '')}`;
      })
      .join('\n');

    this.editingMonsterId = null;
    this.showForm = true;
    this.importDraft = {
      name: item.name,
      entityType: 'MONSTER',
      size: typeof raw.size === 'string' ? raw.size : 'Medium',
      creatureType: typeof raw.type === 'string' ? raw.type : 'Monster',
      alignment: typeof raw.alignment === 'string' ? raw.alignment : 'Neutral',
      armorClass: ac,
      hitPoints: typeof raw.hit_points === 'number' ? raw.hit_points : 10,
      hitDice: typeof raw.hit_dice === 'string' ? raw.hit_dice : '2d8',
      speed: speedParts.join(', ') || '30 ft.',
      challengeRating: raw.challenge_rating !== undefined ? String(raw.challenge_rating) : '1',
      strength: typeof raw.strength === 'number' ? raw.strength : 10,
      dexterity: typeof raw.dexterity === 'number' ? raw.dexterity : 10,
      constitution: typeof raw.constitution === 'number' ? raw.constitution : 10,
      intelligence: typeof raw.intelligence === 'number' ? raw.intelligence : 10,
      wisdom: typeof raw.wisdom === 'number' ? raw.wisdom : 10,
      charisma: typeof raw.charisma === 'number' ? raw.charisma : 10,
      actionsSummary: actionsText || item.summary,
      notes: `Importado da API D&D 5e (${item.index}).`
    };
    this.apiSuggestions = [];
    DomHelper.showToast(`Dados de "${item.name}" carregados no formulário!`, 'info');
    if (this.lastState) {
      void this.render(this.lastState);
    }
  }

  private buildMonsterFormCard(campaignId: number): HTMLElement {
    const editing =
      this.editingMonsterId !== null
        ? this.monsters.find((m) => m.id === this.editingMonsterId) ?? null
        : null;
    const source: Partial<MonsterNpcInput> = editing ?? this.importDraft ?? {};

    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4 h-100' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0',
            text: editing ? `Editar Criatura: ${editing.name}` : 'Cadastrar Monstro / NPC'
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2' });

    const nameIn = this.textIn(source.name ?? '', 'Nome da criatura/NPC', true);
    const typeSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['MONSTER', 'Monstro'],
      ['NPC', 'NPC']
    ] as Array<[EntityType, string]>) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if ((source.entityType ?? 'MONSTER') === val) {
        opt.selected = true;
      }
      typeSelect.appendChild(opt);
    }

    const sizeIn = this.textIn(source.size ?? 'Medium', 'Medium', true);
    const creatureIn = this.textIn(source.creatureType ?? 'Humanoid', 'Humanoid', true);
    const alignIn = this.textIn(source.alignment ?? 'Neutral', 'Neutral', false);
    const crIn = this.textIn(source.challengeRating ?? '1', '1/4, 1, 5...', false);
    const hitDiceIn = this.textIn(source.hitDice ?? '2d8', '2d8+2', false);
    const speedIn = this.textIn(source.speed ?? '30 ft.', '30 ft.', false);

    const acIn = this.numIn(source.armorClass ?? 12, 1, 99);
    const hpIn = this.numIn(source.hitPoints ?? 15, 1, 99999);
    const strIn = this.numIn(source.strength ?? 10, 1, 30);
    const dexIn = this.numIn(source.dexterity ?? 10, 1, 30);
    const conIn = this.numIn(source.constitution ?? 10, 1, 30);
    const intIn = this.numIn(source.intelligence ?? 10, 1, 30);
    const wisIn = this.numIn(source.wisdom ?? 10, 1, 30);
    const chaIn = this.numIn(source.charisma ?? 10, 1, 30);

    const actionsIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: { rows: '3', maxlength: '4000', placeholder: 'Ataques, habilidades especiais e ações...' }
    });
    actionsIn.value = source.actionsSummary ?? '';

    const translateBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold-outline btn-sm py-0 px-2 xsmall',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-translate', 'me-1'), 'Traduzir Ações (EN → PT-BR)']
    });
    translateBtn.addEventListener('click', () => {
      if (!actionsIn.value.trim()) {
        DomHelper.showToast('Informe as ações em inglês para traduzir.', 'warning');
        return;
      }
      void (async () => {
        try {
          translateBtn.disabled = true;
          const res = await this.api.translateEnToPt(actionsIn.value);
          actionsIn.value = res.translatedText;
          DomHelper.showToast(`Traduzido via ${res.provider}!`, 'success');
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao traduzir.', 'danger');
        } finally {
          translateBtn.disabled = false;
        }
      })();
    });

    const notesIn = this.textIn(source.notes ?? '', 'Notas de interpretação / tática', false);

    form.append(
      this.field('Nome', nameIn, 'col-12 col-md-8'),
      this.field('Categoria', typeSelect, 'col-12 col-md-4'),
      this.field('Tamanho', sizeIn, 'col-6 col-md-4'),
      this.field('Tipo de Criatura', creatureIn, 'col-6 col-md-4'),
      this.field('Tendência', alignIn, 'col-12 col-md-4'),
      this.field('CA', acIn, 'col-6 col-md-3'),
      this.field('PV', hpIn, 'col-6 col-md-3'),
      this.field('Dados de Vida', hitDiceIn, 'col-6 col-md-3'),
      this.field('ND (CR)', crIn, 'col-6 col-md-3'),
      this.field('Deslocamento', speedIn, 'col-12 col-md-6'),
      this.field('Notas', notesIn, 'col-12 col-md-6'),
      this.field('FOR', strIn, 'col-4 col-sm-2'),
      this.field('DES', dexIn, 'col-4 col-sm-2'),
      this.field('CON', conIn, 'col-4 col-sm-2'),
      this.field('INT', intIn, 'col-4 col-sm-2'),
      this.field('SAB', wisIn, 'col-4 col-sm-2'),
      this.field('CAR', chaIn, 'col-4 col-sm-2')
    );

    const actionsCol = DomHelper.createElement('div', { className: 'col-12' });
    actionsCol.append(
      DomHelper.createElement('div', {
        className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mb-1',
        children: [
          DomHelper.createElement('label', {
            className: 'form-label xsmall vtt-label mb-0',
            text: 'Ações & Habilidades'
          }),
          translateBtn
        ]
      }),
      actionsIn
    );
    form.appendChild(actionsCol);

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex flex-wrap gap-2 mt-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Alterações' : 'Cadastrar no Bestiário'
      })
    );

    const cancelBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      text: 'Cancelar'
    });
    cancelBtn.addEventListener('click', () => {
      this.editingMonsterId = null;
      this.importDraft = null;
      this.showForm = false;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });
    btns.appendChild(cancelBtn);
    form.appendChild(btns);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const input: MonsterNpcInput = {
        campaignId,
        name: nameIn.value,
        entityType: typeSelect.value as EntityType,
        size: sizeIn.value,
        creatureType: creatureIn.value,
        alignment: alignIn.value,
        armorClass: Number(acIn.value),
        hitPoints: Number(hpIn.value),
        hitDice: hitDiceIn.value,
        speed: speedIn.value,
        challengeRating: crIn.value,
        strength: Number(strIn.value),
        dexterity: Number(dexIn.value),
        constitution: Number(conIn.value),
        intelligence: Number(intIn.value),
        wisdom: Number(wisIn.value),
        charisma: Number(chaIn.value),
        actionsSummary: actionsIn.value,
        notes: notesIn.value
      };
      void this.handleSaveMonster(input);
    });

    card.appendChild(form);
    return card;
  }

  private textIn(value: string, placeholder: string, required: boolean): HTMLInputElement {
    const attrs: Record<string, string> = { type: 'text', placeholder };
    if (required) {
      attrs.required = 'true';
    }
    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs
    });
    input.value = value;
    return input;
  }

  private numIn(value: number, min: number, max: number): HTMLInputElement {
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

  private async handleSaveMonster(input: MonsterNpcInput): Promise<void> {
    try {
      if (this.editingMonsterId !== null) {
        await this.api.updateMonster(this.editingMonsterId, input);
        this.editingMonsterId = null;
        DomHelper.showToast('Criatura/NPC atualizado!', 'success');
      } else {
        await this.api.createMonster(input);
        this.importDraft = null;
        DomHelper.showToast('Criatura/NPC cadastrado!', 'success');
      }
      this.showForm = false;
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar criatura.', 'danger');
    }
  }

  private async handleDeleteMonster(monster: MonsterNpcDTO): Promise<void> {
    if (!window.confirm(`Excluir "${monster.name}" do bestiário?`)) {
      return;
    }
    try {
      await this.api.deleteMonster(monster.id);
      if (this.editingMonsterId === monster.id) {
        this.editingMonsterId = null;
        this.showForm = false;
      }
      DomHelper.showToast('Registro excluído.', 'info');
      if (this.lastState) {
        await this.render(this.lastState);
      }
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao excluir.', 'danger');
    }
  }
}
