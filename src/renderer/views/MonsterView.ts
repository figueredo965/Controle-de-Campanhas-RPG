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
 * View de Monstros, NPCs e Combate com importação da API D&D 5e e tradução (RF07, RF08 e RF09).
 */
export class MonsterView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-monsters');
  private readonly api: ApiClient;

  private monsters: MonsterNpcDTO[] = [];
  private filterType: 'ALL' | EntityType = 'ALL';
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

    const header = DomHelper.createElement('div', {
      className: 'mb-4',
      children: [
        DomHelper.createElement('h2', {
          className: 'h4 fw-bold text-gold mb-1',
          text: 'Bestiário de Monstros & NPCs'
        }),
        DomHelper.createElement('p', {
          className: 'text-secondary small mb-0',
          text: state.activeCampaignId
            ? `Campanha ativa: ${state.activeCampaignName}`
            : 'Selecione uma campanha na barra lateral para acessar o bestiário.'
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
      this.monsters = await this.api.listMonstersByCampaign(state.activeCampaignId);
    } catch (error) {
      this.container.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-danger small',
          text: error instanceof Error ? error.message : 'Erro ao carregar bestiário.'
        })
      );
      return;
    }

    const isDm = state.currentUser.role === 'DM';
    const row = DomHelper.createElement('div', { className: 'row g-4' });
    const listCol = DomHelper.createElement('div', {
      className: isDm ? 'col-12 col-xl-7 vstack gap-3' : 'col-12 vstack gap-3'
    });

    listCol.appendChild(this.buildMonsterListCard(isDm));
    row.appendChild(listCol);

    if (isDm) {
      const formCol = DomHelper.createElement('div', { className: 'col-12 col-xl-5 vstack gap-3' });
      formCol.appendChild(this.buildApiImportCard());
      formCol.appendChild(this.buildMonsterFormCard(state.activeCampaignId));
      row.appendChild(formCol);
    }

    this.container.appendChild(row);
  }

  private buildMonsterListCard(isDm: boolean): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    const topBar = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mb-3',
      children: [
        DomHelper.createElement('h3', {
          className: 'h6 fw-bold mb-0',
          children: [DomHelper.icon('bi-bug-fill', 'me-2 text-danger'), 'Criaturas & Elenco']
        })
      ]
    });

    const filterGroup = DomHelper.createElement('div', { className: 'btn-group btn-group-sm' });
    for (const opt of [
      ['ALL', 'Todos'],
      ['MONSTER', 'Monstros'],
      ['NPC', 'NPCs']
    ] as const) {
      const btn = DomHelper.createElement('button', {
        className: `btn ${this.filterType === opt[0] ? 'btn-warning' : 'btn-outline-secondary'}`,
        attrs: { type: 'button' },
        text: opt[1]
      });
      btn.addEventListener('click', () => {
        this.filterType = opt[0];
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      filterGroup.appendChild(btn);
    }
    topBar.appendChild(filterGroup);
    body.appendChild(topBar);

    const visible =
      this.filterType === 'ALL'
        ? this.monsters
        : this.monsters.filter((m) => m.entityType === this.filterType);

    if (visible.length === 0) {
      body.appendChild(
        DomHelper.createElement('div', {
          className: 'alert alert-secondary mb-0 small',
          text: 'Nenhuma criatura ou NPC cadastrado neste filtro.'
        })
      );
      card.appendChild(body);
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-3' });
    for (const m of visible) {
      const box = DomHelper.createElement('div', { className: 'p-3 rpg-subcard' });

      const header = DomHelper.createElement('div', {
        className: 'd-flex justify-content-between align-items-start gap-2 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('div', { className: 'fw-bold text-light', text: m.name }),
              DomHelper.createElement('div', {
                className: 'small text-secondary',
                text: `${m.size} ${m.creatureType} (${m.alignment}) • Desloc.: ${m.speed}`
              })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'd-flex flex-wrap gap-1',
            children: [
              DomHelper.createElement('span', {
                className: `badge ${m.entityType === 'MONSTER' ? 'text-bg-danger' : 'text-bg-info'}`,
                text: m.entityType
              }),
              DomHelper.createElement('span', {
                className: 'badge text-bg-warning',
                text: `ND ${m.challengeRating}`
              }),
              DomHelper.createElement('span', {
                className: 'badge text-bg-primary',
                text: `CA ${m.armorClass}`
              }),
              DomHelper.createElement('span', {
                className: 'badge text-bg-dark border border-secondary',
                text: `PV ${m.hitPoints} (${m.hitDice})`
              })
            ]
          })
        ]
      });

      const stats = DomHelper.createElement('div', {
        className: 'small text-secondary mb-2',
        text: `FOR ${m.strength} (${DomHelper.formatModifier(m.strength)}) | DES ${
          m.dexterity
        } (${DomHelper.formatModifier(m.dexterity)}) | CON ${
          m.constitution
        } (${DomHelper.formatModifier(m.constitution)}) | INT ${
          m.intelligence
        } (${DomHelper.formatModifier(m.intelligence)}) | SAB ${
          m.wisdom
        } (${DomHelper.formatModifier(m.wisdom)}) | CAR ${
          m.charisma
        } (${DomHelper.formatModifier(m.charisma)})`
      });

      box.append(header, stats);

      if (m.actionsSummary) {
        box.appendChild(
          DomHelper.createElement('p', {
            className: 'small text-light rpg-pre mb-2',
            text: m.actionsSummary
          })
        );
      }

      if (isDm) {
        const acts = DomHelper.createElement('div', { className: 'd-flex gap-2' });
        const editBtn = DomHelper.createElement('button', {
          className: 'btn btn-outline-light btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
        });
        editBtn.addEventListener('click', () => {
          this.editingMonsterId = m.id;
          this.importDraft = null;
          if (this.lastState) {
            void this.render(this.lastState);
          }
        });

        const delBtn = DomHelper.createElement('button', {
          className: 'btn btn-outline-danger btn-sm',
          attrs: { type: 'button' },
          children: [DomHelper.icon('bi-trash', 'me-1'), 'Excluir']
        });
        delBtn.addEventListener('click', () => void this.handleDeleteMonster(m));

        acts.append(editBtn, delBtn);
        box.appendChild(acts);
      }

      list.appendChild(box);
    }

    body.appendChild(list);
    card.appendChild(body);
    return card;
  }

  private buildApiImportCard(): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-2',
        children: [DomHelper.icon('bi-cloud-download', 'me-2 text-info'), 'Importar da API D&D 5e']
      })
    );

    const searchRow = DomHelper.createElement('div', { className: 'input-group input-group-sm mb-2' });
    const queryIn = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: { type: 'text', placeholder: 'Ex.: goblin, dragon, owlbear...' }
    });
    const searchBtn = DomHelper.createElement('button', {
      className: 'btn btn-info fw-semibold',
      attrs: { type: 'button' },
      text: 'Buscar'
    });
    searchRow.append(queryIn, searchBtn);
    body.appendChild(searchRow);

    searchBtn.addEventListener('click', () => {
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
      const list = DomHelper.createElement('div', { className: 'vstack gap-1' });
      for (const item of this.apiSuggestions.slice(0, 6)) {
        const btn = DomHelper.createElement('button', {
          className: 'btn btn-sm btn-outline-secondary text-start',
          attrs: { type: 'button' },
          text: `${item.name} — ${item.summary}`
        });
        btn.addEventListener('click', () => this.applyApiMonsterToDraft(item));
        list.appendChild(btn);
      }
      body.appendChild(list);
    }

    card.appendChild(body);
    return card;
  }

  private applyApiMonsterToDraft(item: DndApiSearchResult): void {
    const raw = item.rawDetails;
    const acField = raw.armor_class;
    let ac = 10;
    if (typeof acField === 'number') {
      ac = acField;
    } else if (Array.isArray(acField) && acField[0] && typeof (acField[0] as Record<string, unknown>).value === 'number') {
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

    const card = DomHelper.createElement('div', { className: 'card rpg-card' });
    const body = DomHelper.createElement('div', { className: 'card-body' });

    body.appendChild(
      DomHelper.createElement('h3', {
        className: 'h6 fw-bold mb-3',
        text: editing ? `Editar: ${editing.name}` : 'Cadastrar Monstro / NPC'
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2' });

    const nameIn = this.textIn(source.name ?? '', 'Nome da criatura/NPC', true);
    const typeSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const t of ['MONSTER', 'NPC'] as EntityType[]) {
      const opt = DomHelper.createElement('option', { text: t, attrs: { value: t } });
      if ((source.entityType ?? 'MONSTER') === t) {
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
      className: 'btn btn-outline-info btn-sm mb-1',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-translate', 'me-1'), 'Traduzir Ações (EN → PT-BR)']
    });
    translateBtn.addEventListener('click', () => {
      if (!actionsIn.value.trim()) {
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
      this.field('Nome', nameIn, 'col-8'),
      this.field('Tipo', typeSelect, 'col-4'),
      this.field('Tamanho', sizeIn, 'col-4'),
      this.field('Tipo Criatura', creatureIn, 'col-4'),
      this.field('Tendência', alignIn, 'col-4'),
      this.field('CA', acIn, 'col-3'),
      this.field('PV', hpIn, 'col-3'),
      this.field('Dados Vida', hitDiceIn, 'col-3'),
      this.field('ND (CR)', crIn, 'col-3'),
      this.field('Deslocamento', speedIn, 'col-6'),
      this.field('Notas', notesIn, 'col-6'),
      this.field('FOR', strIn, 'col-4 col-md-2'),
      this.field('DES', dexIn, 'col-4 col-md-2'),
      this.field('CON', conIn, 'col-4 col-md-2'),
      this.field('INT', intIn, 'col-4 col-md-2'),
      this.field('SAB', wisIn, 'col-4 col-md-2'),
      this.field('CAR', chaIn, 'col-4 col-md-2')
    );

    const actionsCol = DomHelper.createElement('div', { className: 'col-12' });
    actionsCol.append(
      DomHelper.createElement('div', {
        className: 'd-flex justify-content-between align-items-center mb-1',
        children: [
          DomHelper.createElement('label', { className: 'form-label small mb-0', text: 'Ações & Habilidades' }),
          translateBtn
        ]
      }),
      actionsIn
    );
    form.appendChild(actionsCol);

    const btns = DomHelper.createElement('div', { className: 'col-12 d-flex gap-2 mt-2' });
    btns.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-warning btn-sm fw-semibold',
        attrs: { type: 'submit' },
        text: editing ? 'Salvar Criatura' : 'Cadastrar Criatura'
      })
    );
    if (editing || this.importDraft) {
      const cancel = DomHelper.createElement('button', {
        className: 'btn btn-outline-secondary btn-sm',
        attrs: { type: 'button' },
        text: 'Limpar'
      });
      cancel.addEventListener('click', () => {
        this.editingMonsterId = null;
        this.importDraft = null;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      btns.appendChild(cancel);
    }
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

    body.appendChild(form);
    card.appendChild(body);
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
      DomHelper.createElement('label', { className: 'form-label small mb-1', text: label }),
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
