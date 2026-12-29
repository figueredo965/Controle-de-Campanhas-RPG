import type {
  AbilityKey,
  CharacterDTO,
  CharacterInput,
  CharacterSaveEntry,
  CharacterSkillEntry,
  CharacterType,
  CharacterVisibility,
  DndApiSearchResult,
  PlayerDTO,
  RollMode,
  RollVisibility,
  SkillProficiencyLevel,
  UserDTO
} from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import {
  DiceRollResult,
  DomHelper,
  SHEET_ABILITIES,
  SHEET_SKILLS
} from '../utils/DomHelper.js';

export interface CharacterViewState {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
  activeCampaignSystemLabel?: string;
  players: PlayerDTO[];
}

type SheetMainTab = 'BASE' | 'BIO' | 'MAGIAS';
type SheetQuickTab =
  | 'sheet'
  | 'inventory'
  | 'quests'
  | 'overview'
  | 'lore'
  | 'relationships'
  | 'gallery'
  | 'tech'
  | 'titles'
  | 'tokens'
  | 'notes'
  | 'documents';

const QUICK_NAV_ITEMS: ReadonlyArray<{ key: SheetQuickTab; label: string; icon: string }> = [
  { key: 'sheet', label: 'Ficha', icon: 'bi-layout-three-columns' },
  { key: 'inventory', label: 'Inventário', icon: 'bi-backpack2' },
  { key: 'quests', label: 'Missões / Afazeres', icon: 'bi-list-check' },
  { key: 'overview', label: 'Visão geral', icon: 'bi-compass' },
  { key: 'lore', label: 'História', icon: 'bi-book' },
  { key: 'relationships', label: 'Relacionamentos', icon: 'bi-people' },
  { key: 'gallery', label: 'Galeria', icon: 'bi-images' },
  { key: 'tech', label: 'Ficha técnica', icon: 'bi-sliders' },
  { key: 'titles', label: 'Títulos', icon: 'bi-award' },
  { key: 'tokens', label: 'Tokens', icon: 'bi-person-circle' },
  { key: 'notes', label: 'Anotações', icon: 'bi-journal-text' },
  { key: 'documents', label: 'Documentos', icon: 'bi-file-earmark-text' }
];

/**
 * View de Personagens — Folha Visual Clássica em 3 Colunas estilo Roll20 (Sprint 3).
 */
export class CharacterView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-characters');
  private readonly api: ApiClient;
  private readonly onOpenInventory?: (characterId: number) => void;
  private readonly onDataChanged?: () => Promise<void>;
  private readonly onRoll?: (roll: DiceRollResult) => void;

  private characters: CharacterDTO[] = [];
  private selectedCharacter: CharacterDTO | null = null;
  private editingCharacterId: number | null = null;
  private showForm = false;
  private searchFilter = '';
  private equipSearchResults: DndApiSearchResult[] = [];
  private activeMainTab: SheetMainTab = 'BASE';
  private activeQuickTab: SheetQuickTab = 'sheet';
  private hpAdjustAmount = 1;
  private hpAdjustTarget: 'auto' | 'hp' | 'temp' = 'auto';
  private lastState: CharacterViewState | null = null;

  constructor(
    api: ApiClient,
    onOpenInventory?: (characterId: number) => void,
    onDataChanged?: () => Promise<void>,
    onRoll?: (roll: DiceRollResult) => void
  ) {
    this.api = api;
    this.onOpenInventory = onOpenInventory;
    this.onDataChanged = onDataChanged;
    this.onRoll = onRoll;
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
          ? `Mesa ativa: ${state.activeCampaignName} • Folha clássica 3 colunas, rolagem rápida, PV Temp e Testes contra a Morte.`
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

    if (this.selectedCharacter) {
      this.container.appendChild(this.buildCompactCharacterStrip(state));
      this.container.appendChild(this.buildFullThreeColumnSheet(state, this.selectedCharacter));
      return;
    }

    const listWrap = DomHelper.createElement('div', { className: 'vstack gap-3' });
    listWrap.appendChild(this.buildFilterBar());
    listWrap.appendChild(this.buildCharacterCardsContainer(state));
    this.container.appendChild(listWrap);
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

  private getAbilityScore(char: CharacterDTO, key: AbilityKey): number {
    switch (key) {
      case 'strength':
        return char.strength;
      case 'dexterity':
        return char.dexterity;
      case 'constitution':
        return char.constitution;
      case 'intelligence':
        return char.intelligence;
      case 'wisdom':
        return char.wisdom;
      case 'charisma':
        return char.charisma;
    }
  }

  private getEffectiveSaves(char: CharacterDTO): CharacterSaveEntry[] {
    const existing = char.savingThrows ?? [];
    return SHEET_ABILITIES.map((ab) => {
      const found = existing.find((s) => s.ability === ab.key);
      return found ?? { ability: ab.key, proficient: false, bonus: 0 };
    });
  }

  private getEffectiveSkills(char: CharacterDTO): CharacterSkillEntry[] {
    const existing = char.skills ?? [];
    return SHEET_SKILLS.map((sk) => {
      const found = existing.find((s) => s.id === sk.id);
      return (
        found ?? {
          id: sk.id,
          label: sk.label,
          ability: sk.ability,
          proficiency: 'none' as SkillProficiencyLevel,
          bonus: 0
        }
      );
    });
  }

  private getPassivePerception(char: CharacterDTO): number {
    const profBonus = DomHelper.getProficiencyBonus(char.level);
    const skills = this.getEffectiveSkills(char);
    const perc = skills.find((s) => s.id === 'perception');
    const wisMod = DomHelper.getAbilityModifier(char.wisdom);
    const prof =
      perc?.proficiency === 'expertise'
        ? profBonus * 2
        : perc?.proficiency === 'proficient'
          ? profBonus
          : 0;
    return 10 + wisMod + prof + (perc?.bonus ?? 0);
  }

  private buildCharacterInputFromDTO(
    char: CharacterDTO,
    overrides: Partial<CharacterInput> = {}
  ): CharacterInput {
    return {
      campaignId: char.campaignId,
      playerId: char.playerId,
      name: char.name,
      race: char.race,
      characterClass: char.characterClass,
      level: char.level,
      hpCurrent: char.hpCurrent,
      hpMax: char.hpMax,
      armorClass: char.armorClass,
      strength: char.strength,
      dexterity: char.dexterity,
      constitution: char.constitution,
      intelligence: char.intelligence,
      wisdom: char.wisdom,
      charisma: char.charisma,
      xp: char.xp,
      notes: char.notes,
      characterType: char.characterType ?? 'pc',
      raceSpecies: char.raceSpecies ?? char.race,
      subrace: char.subrace ?? '',
      creatureType: char.creatureType ?? 'Humanoide',
      classes: char.classes ?? [{ name: char.characterClass, level: char.level }],
      backgroundAscendant: char.backgroundAscendant ?? '',
      alignment: char.alignment ?? '',
      inspiration: Boolean(char.inspiration),
      hpTemp: Math.max(0, char.hpTemp ?? 0),
      hitDiceTotal: char.hitDiceTotal ?? char.level,
      hitDiceCurrent: char.hitDiceCurrent ?? char.hitDiceTotal ?? char.level,
      hitDieType: char.hitDieType ?? 'd8',
      deathSavesSuccess: char.deathSavesSuccess ?? 0,
      deathSavesFail: char.deathSavesFail ?? 0,
      damageResistances: char.damageResistances ?? [],
      initiativeBonus: char.initiativeBonus ?? 0,
      speed: char.speed ?? '9 m (30 ft)',
      passivePerception: char.passivePerception ?? this.getPassivePerception(char),
      rollVisibility: char.rollVisibility ?? 'public',
      rollMode: char.rollMode ?? 'normal',
      attributes: char.attributes ?? {},
      savingThrows: this.getEffectiveSaves(char),
      skills: this.getEffectiveSkills(char),
      proficienciesLanguages: char.proficienciesLanguages ?? [],
      attacksSpells: char.attacksSpells ?? [],
      globalDamageModifiers: char.globalDamageModifiers ?? [],
      featuresResources: char.featuresResources ?? [],
      personalityTraits: char.personalityTraits ?? '',
      ideals: char.ideals ?? '',
      bonds: char.bonds ?? '',
      flaws: char.flaws ?? '',
      questsTasks: char.questsTasks ?? [],
      customTabs: char.customTabs ?? [],
      lore: char.lore ?? '',
      titles: char.titles ?? [],
      gallery: char.gallery ?? [],
      relationships: char.relationships ?? [],
      visibility: char.visibility ?? 'shared_players',
      ...overrides
    };
  }

  private async patchCharacter(
    char: CharacterDTO,
    overrides: Partial<CharacterInput>,
    toastMessage?: string
  ): Promise<CharacterDTO | null> {
    try {
      const updated = await this.api.updateCharacter(
        char.id,
        this.buildCharacterInputFromDTO(char, overrides)
      );
      if (this.selectedCharacter?.id === char.id) {
        this.selectedCharacter = updated;
      }
      if (toastMessage) {
        DomHelper.showToast(toastMessage, 'success');
      }
      if (this.lastState) {
        await this.render(this.lastState);
      }
      return updated;
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Erro ao salvar alteração da ficha.',
        'danger'
      );
      return null;
    }
  }

  private triggerSheetRoll(char: CharacterDTO, label: string, modifier: number): DiceRollResult {
    const mode: RollMode = char.rollMode ?? 'normal';
    const visibility: RollVisibility = char.rollVisibility ?? 'public';
    const result = DomHelper.rollD20Check(`${char.name} • ${label}`, modifier, mode, visibility);
    this.onRoll?.(result);

    const visLabel = visibility === 'gm' ? '[MESTRE] ' : '';
    const detail =
      result.rolls.length > 1
        ? `dados [${result.rolls.join(', ')}] → ${result.chosenRoll}`
        : `dado ${result.rolls[0]}`;
    const critTag = result.isNatural20 ? ' • CRÍTICO!' : result.isNatural1 ? ' • FALHA CRÍTICA!' : '';
    DomHelper.showToast(
      `${visLabel}${label}: ${result.total} (${detail}, mod ${modifier >= 0 ? `+${modifier}` : modifier})${critTag}`,
      result.isNatural20 ? 'success' : result.isNatural1 ? 'danger' : 'info'
    );
    return result;
  }

  private buildCompactCharacterStrip(state: CharacterViewState): HTMLElement {
    const strip = DomHelper.createElement('div', {
      className: 'vtt-card p-2 px-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2'
    });

    const buttons = DomHelper.createElement('div', { className: 'd-flex flex-wrap align-items-center gap-1' });
    for (const ch of this.characters) {
      const isSelected = ch.id === this.selectedCharacter?.id;
      const btn = DomHelper.createElement('button', {
        className: `btn btn-sm py-1 ${isSelected ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
        attrs: { type: 'button' },
        text: `${ch.name} (Nv ${ch.level})`
      });
      btn.addEventListener('click', () => void this.selectCharacter(ch.id));
      buttons.appendChild(btn);
    }

    const backBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm py-1',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-grid-3x3-gap', 'me-1'), 'Ver Cards']
    });
    backBtn.addEventListener('click', () => {
      this.selectedCharacter = null;
      if (this.lastState) {
        void this.render(this.lastState);
      }
    });

    strip.append(buttons, backBtn);
    void state;
    return strip;
  }

  private buildFullThreeColumnSheet(state: CharacterViewState, char: CharacterDTO): HTMLElement {
    const canModify = this.canModifyCharacter(char, state);
    const shell = DomHelper.createElement('section', { className: 'vtt-sheet-shell' });

    shell.appendChild(this.buildSheetHeader(state, char, canModify));
    shell.appendChild(this.buildSheetRollBar(char, canModify));
    shell.appendChild(this.buildSheetSubTabsAndQuickNav(char));

    if (this.activeQuickTab === 'inventory') {
      shell.appendChild(this.buildInlineInventoryPanel(char, canModify));
    } else if (this.activeQuickTab !== 'sheet') {
      shell.appendChild(this.buildSecondaryQuickPanel(char, canModify));
    } else if (this.activeMainTab === 'BASE') {
      shell.appendChild(this.buildBaseThreeColumns(char, canModify));
    } else if (this.activeMainTab === 'BIO') {
      shell.appendChild(this.buildBioTabPanel(char, canModify));
    } else {
      shell.appendChild(this.buildSpellsPlaceholderPanel(char));
    }

    return shell;
  }

  private buildSheetHeader(
    state: CharacterViewState,
    char: CharacterDTO,
    canModify: boolean
  ): HTMLElement {
    const header = DomHelper.createElement('header', { className: 'vtt-sheet-header' });
    const systemLabel = state.activeCampaignSystemLabel || 'D&D 5e';
    const xpInfo = DomHelper.getXpProgress(char.xp, char.level);
    const classText =
      char.classes && char.classes.length > 0
        ? char.classes
            .map((c) => `${c.name}${c.subclass ? ` (${c.subclass})` : ''} ${c.level}`)
            .join(' / ')
        : `${char.characterClass} ${char.level}`;
    const raceText = char.subrace
      ? `${char.raceSpecies || char.race} (${char.subrace})`
      : char.raceSpecies || char.race;

    const emblem = DomHelper.createElement('div', {
      className: 'vtt-sheet-emblem',
      children: [
        DomHelper.icon(DomHelper.getClassIcon(char.characterClass)),
        DomHelper.createElement('span', { text: systemLabel.slice(0, 10) })
      ]
    });

    const metaGrid = DomHelper.createElement('div', { className: 'vtt-sheet-meta-grid' });
    const metas: Array<[string, string]> = [
      ['Classe / Subclasse', classText],
      ['Raça / Sub-raça', raceText],
      ['Tipo de Criatura', char.creatureType || 'Humanoide'],
      ['Antecedente', char.backgroundAscendant || '—'],
      ['Alinhamento', char.alignment || '—'],
      [
        'Experiência (XP)',
        xpInfo.nextLevelXp
          ? `${char.xp.toLocaleString('pt-BR')} / ${xpInfo.nextLevelXp.toLocaleString('pt-BR')}`
          : `${char.xp.toLocaleString('pt-BR')} (Máx)`
      ]
    ];
    for (const [label, value] of metas) {
      metaGrid.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-sheet-meta-item',
          children: [
            DomHelper.createElement('span', { className: 'vtt-sheet-meta-label', text: label }),
            DomHelper.createElement('span', {
              className: 'vtt-sheet-meta-value',
              text: value,
              attrs: { title: value }
            })
          ]
        })
      );
    }

    const identity = DomHelper.createElement('div', {
      className: 'min-w-0',
      children: [
        DomHelper.createElement('div', {
          className: 'd-flex flex-wrap align-items-center gap-2',
          children: [
            DomHelper.createElement('h2', {
              className: 'h5 vtt-title text-gold mb-0 text-truncate',
              text: char.name
            }),
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-neutral',
              text: char.characterType === 'npc' ? 'NPC' : 'PJ'
            }),
            DomHelper.createElement('span', {
              className: 'vtt-badge vtt-badge-gold',
              text: `Nível ${char.level}`
            }),
            char.visibility === 'private_gm'
              ? DomHelper.createElement('span', {
                  className: 'vtt-badge vtt-badge-danger',
                  text: 'Privado (DM)'
                })
              : null
          ]
        }),
        metaGrid,
        DomHelper.createElement('div', {
          className: 'mt-2',
          children: [DomHelper.createProgressBar(xpInfo.percent, 'xp', `XP de ${char.name}`)]
        })
      ]
    });

    const actions = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-1 justify-content-end' });
    if (canModify) {
      const editBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button', title: 'Editar dados completos' },
        children: [DomHelper.icon('bi-pencil', 'me-1'), 'Editar']
      });
      editBtn.addEventListener('click', () => {
        this.editingCharacterId = char.id;
        this.showForm = true;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      actions.appendChild(editBtn);

      const delBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        attrs: { type: 'button', title: 'Excluir personagem' },
        children: [DomHelper.icon('bi-trash')]
      });
      delBtn.addEventListener('click', () => void this.handleDeleteCharacter(char));
      actions.appendChild(delBtn);
    }

    if (this.onOpenInventory) {
      const invBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button', title: 'Abrir módulo de inventário' },
        children: [DomHelper.icon('bi-backpack2')]
      });
      invBtn.addEventListener('click', () => this.onOpenInventory?.(char.id));
      actions.appendChild(invBtn);
    }

    header.append(emblem, identity, actions);
    return header;
  }

  private buildSheetRollBar(char: CharacterDTO, canModify: boolean): HTMLElement {
    const bar = DomHelper.createElement('div', { className: 'vtt-sheet-rollbar' });
    const visibility: RollVisibility = char.rollVisibility ?? 'public';
    const rollMode: RollMode = char.rollMode ?? 'normal';

    const visGroup = DomHelper.createElement('div', { className: 'vtt-sheet-segmented' });
    for (const [val, label] of [
      ['public', 'PÚBLICO'],
      ['gm', 'MESTRE']
    ] as ReadonlyArray<[RollVisibility, string]>) {
      const btn = DomHelper.createElement('button', {
        className: visibility === val ? (val === 'gm' ? 'is-active is-gm' : 'is-active') : '',
        attrs: { type: 'button' },
        text: label
      });
      btn.addEventListener('click', () => {
        if (!canModify) {
          return;
        }
        void this.patchCharacter(char, { rollVisibility: val });
      });
      visGroup.appendChild(btn);
    }

    const modeGroup = DomHelper.createElement('div', { className: 'vtt-sheet-segmented' });
    for (const [val, label] of [
      ['advantage', 'VANTAGEM'],
      ['normal', 'NORMAL'],
      ['disadvantage', 'DESVANTAGEM']
    ] as ReadonlyArray<[RollMode, string]>) {
      const btn = DomHelper.createElement('button', {
        className: rollMode === val ? 'is-active' : '',
        attrs: { type: 'button' },
        text: label
      });
      btn.addEventListener('click', () => {
        if (!canModify) {
          return;
        }
        void this.patchCharacter(char, { rollMode: val });
      });
      modeGroup.appendChild(btn);
    }

    const hint = DomHelper.createElement('span', {
      className: 'xsmall vtt-muted',
      children: [
        DomHelper.icon('bi-dice-5-fill', 'me-1 text-gold'),
        'Clique em atributos, salvaguardas, perícias ou iniciativa para rolar'
      ]
    });

    bar.append(visGroup, hint, modeGroup);
    return bar;
  }

  private buildSheetSubTabsAndQuickNav(char: CharacterDTO): HTMLElement {
    const wrap = DomHelper.createElement('div', { className: 'vstack gap-2' });
    const tabsRow = DomHelper.createElement('div', { className: 'vtt-sheet-subtabs' });

    for (const tab of ['BASE', 'BIO', 'MAGIAS'] as const) {
      const active = this.activeQuickTab === 'sheet' && this.activeMainTab === tab;
      const btn = DomHelper.createElement('button', {
        className: `btn btn-sm py-1 px-3 ${active ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
        attrs: { type: 'button' },
        text: tab
      });
      btn.addEventListener('click', () => {
        this.activeQuickTab = 'sheet';
        this.activeMainTab = tab;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      tabsRow.appendChild(btn);
    }

    const quickNav = DomHelper.createElement('div', { className: 'vtt-sheet-quicknav' });
    for (const item of QUICK_NAV_ITEMS) {
      const pill = DomHelper.createElement('button', {
        className: `vtt-sheet-pill ${this.activeQuickTab === item.key ? 'is-active' : ''}`,
        attrs: { type: 'button' },
        children: [DomHelper.icon(item.icon, 'me-1'), item.label]
      });
      pill.addEventListener('click', () => {
        this.activeQuickTab = item.key;
        if (this.lastState) {
          void this.render(this.lastState);
        }
      });
      quickNav.appendChild(pill);
    }

    void char;
    wrap.append(tabsRow, quickNav);
    return wrap;
  }

  private buildBaseThreeColumns(char: CharacterDTO, canModify: boolean): HTMLElement {
    const grid = DomHelper.createElement('div', { className: 'vtt-sheet-3col' });
    grid.append(
      this.buildLeftColumn(char, canModify),
      this.buildCenterColumn(char, canModify),
      this.buildRightColumn(char, canModify)
    );
    return grid;
  }

  private buildLeftColumn(char: CharacterDTO, canModify: boolean): HTMLElement {
    const col = DomHelper.createElement('div', { className: 'vtt-sheet-col' });
    const profBonus = DomHelper.getProficiencyBonus(char.level);
    const saves = this.getEffectiveSaves(char);
    const skills = this.getEffectiveSkills(char);
    const passivePerc = this.getPassivePerception(char);

    const split = DomHelper.createElement('div', { className: 'vtt-sheet-left-split' });

    // Cards verticais dos 6 atributos com selo oval
    const abilitiesCol = DomHelper.createElement('div', { className: 'vtt-sheet-abilities-col' });
    for (const ab of SHEET_ABILITIES) {
      const score = this.getAbilityScore(char, ab.key);
      const mod = DomHelper.getAbilityModifier(score);
      const card = DomHelper.createElement('button', {
        className: 'vtt-sheet-ability-card',
        attrs: { type: 'button', title: `Rolar teste de ${ab.label}` },
        children: [
          DomHelper.createElement('span', { className: 'vtt-sheet-ability-label', text: ab.shortLabel }),
          DomHelper.createElement('span', {
            className: 'vtt-sheet-ability-mod',
            text: mod >= 0 ? `+${mod}` : `${mod}`
          }),
          DomHelper.createElement('span', { className: 'vtt-sheet-ability-score', text: String(score) })
        ]
      });
      card.addEventListener('click', () => this.triggerSheetRoll(char, ab.label, mod));
      abilitiesCol.appendChild(card);
    }

    const rightStack = DomHelper.createElement('div', { className: 'vstack gap-2 min-w-0' });

    // Inspiração + Bônus de Proficiência
    const inspBtn = DomHelper.createElement('button', {
      className: `vtt-sheet-insp-btn ${char.inspiration ? 'is-active' : ''}`,
      attrs: { type: 'button', title: 'Alternar Inspiração' },
      children: [
        DomHelper.createElement('span', {
          children: [DomHelper.icon(char.inspiration ? 'bi-star-fill' : 'bi-star', 'me-1'), 'Inspiração']
        }),
        DomHelper.createElement('span', { text: char.inspiration ? 'SIM' : 'NÃO' })
      ]
    });
    inspBtn.addEventListener('click', () => {
      if (!canModify) return;
      void this.patchCharacter(char, { inspiration: !char.inspiration });
    });

    const profBox = DomHelper.createElement('div', {
      className: 'vtt-sheet-box py-2 d-flex align-items-center justify-content-between',
      children: [
        DomHelper.createElement('span', { className: 'xsmall fw-semibold vtt-muted', text: 'Proficiência' }),
        DomHelper.createElement('span', { className: 'badge text-bg-warning', text: `+${profBonus}` })
      ]
    });

    // Salvaguardas
    const savesBox = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    savesBox.appendChild(DomHelper.createElement('div', { className: 'vtt-sheet-box-title', text: 'Salvaguardas' }));
    for (const ab of SHEET_ABILITIES) {
      const entry = saves.find((s) => s.ability === ab.key) ?? {
        ability: ab.key,
        proficient: false,
        bonus: 0
      };
      const total =
        DomHelper.getAbilityModifier(this.getAbilityScore(char, ab.key)) +
        (entry.proficient ? profBonus : 0) +
        (entry.bonus ?? 0);

      const dot = DomHelper.createElement('button', {
        className: `vtt-sheet-prof-dot ${entry.proficient ? 'is-prof' : ''}`,
        attrs: { type: 'button', title: `Proficiência em salvaguarda de ${ab.label}` }
      });
      dot.addEventListener('click', () => {
        if (!canModify) return;
        const next = saves.map((s) =>
          s.ability === ab.key ? { ...s, proficient: !s.proficient } : s
        );
        void this.patchCharacter(char, { savingThrows: next });
      });

      const rollBtn = DomHelper.createElement('button', {
        className: 'vtt-sheet-roll-btn',
        attrs: { type: 'button' },
        children: [
          DomHelper.createElement('span', { className: 'text-truncate', text: ab.label }),
          DomHelper.createElement('strong', {
            className: 'text-gold',
            text: total >= 0 ? `+${total}` : `${total}`
          })
        ]
      });
      rollBtn.addEventListener('click', () =>
        this.triggerSheetRoll(char, `Salvaguarda ${ab.shortLabel}`, total)
      );

      const row = DomHelper.createElement('div', { className: 'vtt-sheet-stat-row', children: [dot, rollBtn] });
      savesBox.appendChild(row);
    }

    // Perícias (18)
    const skillsBox = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    skillsBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        children: [
          'Perícias',
          DomHelper.createElement('span', { className: 'xsmall vtt-muted fw-normal', text: 'clique p/ prof/esp' })
        ]
      })
    );
    for (const sk of skills) {
      const abDef = SHEET_ABILITIES.find((a) => a.key === sk.ability);
      const total =
        DomHelper.getAbilityModifier(this.getAbilityScore(char, sk.ability)) +
        (sk.proficiency === 'expertise'
          ? profBonus * 2
          : sk.proficiency === 'proficient'
            ? profBonus
            : 0) +
        (sk.bonus ?? 0);

      const dotClass =
        sk.proficiency === 'expertise'
          ? 'vtt-sheet-prof-dot is-expert'
          : sk.proficiency === 'proficient'
            ? 'vtt-sheet-prof-dot is-prof'
            : 'vtt-sheet-prof-dot';

      const dot = DomHelper.createElement('button', {
        className: dotClass,
        attrs: {
          type: 'button',
          title: `${sk.label}: ${sk.proficiency === 'expertise' ? 'Especialização (2x)' : sk.proficiency === 'proficient' ? 'Proficiente' : 'Sem proficiência'}`
        },
        text: sk.proficiency === 'expertise' ? 'E' : ''
      });
      dot.addEventListener('click', () => {
        if (!canModify) return;
        const cycle: Record<SkillProficiencyLevel, SkillProficiencyLevel> = {
          none: 'proficient',
          proficient: 'expertise',
          expertise: 'none'
        };
        const next = skills.map((item) =>
          item.id === sk.id ? { ...item, proficiency: cycle[item.proficiency] } : item
        );
        void this.patchCharacter(char, { skills: next });
      });

      const rollBtn = DomHelper.createElement('button', {
        className: 'vtt-sheet-roll-btn',
        attrs: { type: 'button' },
        children: [
          DomHelper.createElement('span', {
            className: 'text-truncate',
            text: `${sk.label} (${abDef?.shortLabel ?? ''})`
          }),
          DomHelper.createElement('strong', {
            className: sk.proficiency !== 'none' ? 'text-gold' : 'vtt-muted',
            text: total >= 0 ? `+${total}` : `${total}`
          })
        ]
      });
      rollBtn.addEventListener('click', () => this.triggerSheetRoll(char, sk.label, total));

      skillsBox.appendChild(
        DomHelper.createElement('div', { className: 'vtt-sheet-stat-row', children: [dot, rollBtn] })
      );
    }

    rightStack.append(inspBtn, profBox, savesBox, skillsBox);
    split.append(abilitiesCol, rightStack);
    col.appendChild(split);

    // Percepção Passiva
    col.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box d-flex align-items-center justify-content-between',
        children: [
          DomHelper.createElement('span', {
            className: 'xsmall fw-semibold',
            text: 'Sabedoria Passiva (Percepção)'
          }),
          DomHelper.createElement('span', {
            className: 'vtt-badge vtt-badge-gold',
            text: String(passivePerc)
          })
        ]
      })
    );

    // Proficiências & Idiomas
    col.appendChild(this.buildProficienciesBox(char, canModify));

    return col;
  }

  private buildProficienciesBox(char: CharacterDTO, canModify: boolean): HTMLElement {
    const box = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    box.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        text: 'Proficiências & Idiomas'
      })
    );

    const list = char.proficienciesLanguages ?? [];
    if (list.length === 0) {
      box.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted fst-italic mb-2',
          text: 'Nenhuma proficiência ou idioma listado.'
        })
      );
    } else {
      const tags = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-1 mb-2' });
      list.forEach((item, idx) => {
        const tag = DomHelper.createElement('span', {
          className: 'vtt-badge vtt-badge-neutral d-inline-flex align-items-center gap-1',
          children: [item]
        });
        if (canModify) {
          const rm = DomHelper.createElement('button', {
            className: 'btn p-0 border-0 text-danger-vtt xsmall lh-1',
            attrs: { type: 'button', title: 'Remover' },
            text: '×'
          });
          rm.addEventListener('click', () => {
            const next = list.filter((_, i) => i !== idx);
            void this.patchCharacter(char, { proficienciesLanguages: next });
          });
          tag.appendChild(rm);
        }
        tags.appendChild(tag);
      });
      box.appendChild(tags);
    }

    if (canModify) {
      const form = DomHelper.createElement('form', { className: 'input-group input-group-sm' });
      const input = DomHelper.createElement('input', {
        className: 'form-control',
        attrs: { type: 'text', placeholder: 'Ex.: Comum, Élfico, Espadas...' }
      });
      const addBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline',
        attrs: { type: 'submit' },
        text: '+'
      });
      form.append(input, addBtn);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = input.value.trim();
        if (!val) return;
        void this.patchCharacter(char, { proficienciesLanguages: [...list, val] });
      });
      box.appendChild(form);
    }

    return box;
  }

  private buildCenterColumn(char: CharacterDTO, canModify: boolean): HTMLElement {
    const col = DomHelper.createElement('div', { className: 'vtt-sheet-col' });
    const initMod = DomHelper.getAbilityModifier(char.dexterity) + (char.initiativeBonus ?? 0);

    // CA / Iniciativa / Deslocamento
    const acBadge = DomHelper.createElement('div', {
      className: 'vtt-sheet-combat-badge is-ac',
      children: [
        DomHelper.createElement('span', { className: 'vtt-sheet-meta-label', text: 'CA' }),
        DomHelper.createElement('span', { className: 'vtt-sheet-combat-val text-gold', text: String(char.armorClass) })
      ]
    });

    const initBadge = DomHelper.createElement('button', {
      className: 'vtt-sheet-combat-badge is-clickable',
      attrs: { type: 'button', title: 'Rolar Iniciativa' },
      children: [
        DomHelper.createElement('span', { className: 'vtt-sheet-meta-label', text: 'Iniciativa' }),
        DomHelper.createElement('span', {
          className: 'vtt-sheet-combat-val',
          text: initMod >= 0 ? `+${initMod}` : `${initMod}`
        })
      ]
    });
    initBadge.addEventListener('click', () => this.triggerSheetRoll(char, 'Iniciativa', initMod));

    const speedBadge = DomHelper.createElement('div', {
      className: 'vtt-sheet-combat-badge',
      children: [
        DomHelper.createElement('span', { className: 'vtt-sheet-meta-label', text: 'Deslocamento' }),
        DomHelper.createElement('span', {
          className: 'vtt-sheet-combat-val is-speed',
          text: char.speed || '9 m (30 ft)'
        })
      ]
    });

    col.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-combat-badges',
        children: [acBadge, initBadge, speedBadge]
      })
    );

    // Bloco de Pontos de Vida + PV Temp + Dano/Cura
    const hpBox = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    const hpTemp = Math.max(0, char.hpTemp ?? 0);
    const hpPercent = char.hpMax > 0 ? (char.hpCurrent / char.hpMax) * 100 : 0;

    hpBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        children: [
          'Pontos de Vida',
          DomHelper.createElement('span', {
            className: 'xsmall vtt-muted fw-normal',
            text: `Máx: ${char.hpMax}`
          })
        ]
      })
    );

    hpBox.appendChild(
      DomHelper.createElement('div', {
        className: 'd-flex align-items-end justify-content-between gap-3 mb-2',
        children: [
          DomHelper.createElement('div', {
            children: [
              DomHelper.createElement('span', { className: 'vtt-sheet-hp-big', text: String(char.hpCurrent) }),
              DomHelper.createElement('span', { className: 'small vtt-muted ms-1', text: `/ ${char.hpMax}` })
            ]
          }),
          DomHelper.createElement('div', {
            className: 'text-end',
            children: [
              DomHelper.createElement('div', { className: 'vtt-sheet-meta-label', text: 'PV Temp' }),
              DomHelper.createElement('div', {
                className: `h5 mb-0 fw-bold ${hpTemp > 0 ? 'text-info' : 'vtt-muted'}`,
                text: String(hpTemp)
              })
            ]
          })
        ]
      })
    );

    hpBox.appendChild(DomHelper.createProgressBar(hpPercent, 'hp', `PV de ${char.name}`));

    if (canModify) {
      const ctrlRow = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2 mt-3 align-items-center' });
      const amountIn = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: { type: 'number', min: '1', max: '9999', step: '1' }
      });
      amountIn.style.width = '76px';
      amountIn.value = String(this.hpAdjustAmount);
      amountIn.addEventListener('input', () => {
        const parsed = Math.floor(Number(amountIn.value));
        if (Number.isFinite(parsed) && parsed > 0) {
          this.hpAdjustAmount = parsed;
        }
      });

      const targetSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
      targetSelect.style.width = '145px';
      for (const [val, label] of [
        ['auto', 'Auto (Temp → PV)'],
        ['hp', 'Apenas PV Atual'],
        ['temp', 'Apenas PV Temp']
      ] as const) {
        const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
        if (this.hpAdjustTarget === val) opt.selected = true;
        targetSelect.appendChild(opt);
      }
      targetSelect.addEventListener('change', () => {
        this.hpAdjustTarget = targetSelect.value as 'auto' | 'hp' | 'temp';
      });

      const dmgBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        attrs: { type: 'button' },
        text: 'Dano'
      });
      dmgBtn.addEventListener('click', () => {
        const amt = Math.max(1, Math.floor(Number(amountIn.value) || 1));
        if (this.hpAdjustTarget === 'temp') {
          void this.patchCharacter(char, { hpTemp: Math.max(0, hpTemp - amt) });
        } else if (this.hpAdjustTarget === 'hp') {
          void this.patchCharacter(char, { hpCurrent: Math.max(0, char.hpCurrent - amt) });
        } else {
          const absorbed = Math.min(hpTemp, amt);
          const remaining = amt - absorbed;
          void this.patchCharacter(char, {
            hpTemp: hpTemp - absorbed,
            hpCurrent: Math.max(0, char.hpCurrent - remaining)
          });
        }
      });

      const healBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        attrs: { type: 'button' },
        text: 'Cura / +Temp'
      });
      healBtn.addEventListener('click', () => {
        const amt = Math.max(1, Math.floor(Number(amountIn.value) || 1));
        if (this.hpAdjustTarget === 'temp') {
          void this.patchCharacter(char, { hpTemp: hpTemp + amt });
        } else {
          void this.patchCharacter(char, {
            hpCurrent: Math.min(char.hpMax, char.hpCurrent + amt)
          });
        }
      });

      ctrlRow.append(amountIn, targetSelect, dmgBtn, healBtn);
      hpBox.appendChild(ctrlRow);
    }

    col.appendChild(hpBox);

    // Dados de Vida & Testes contra a Morte lado a lado
    const vitalityRow = DomHelper.createElement('div', { className: 'row g-2' });

    const hitDiceCol = DomHelper.createElement('div', { className: 'col-12 col-sm-6' });
    const hitDiceTotal = Math.max(1, char.hitDiceTotal ?? char.level);
    const hitDiceCurrent = Math.max(0, Math.min(hitDiceTotal, char.hitDiceCurrent ?? hitDiceTotal));
    const hitDieType = char.hitDieType || 'd8';
    const hdBox = DomHelper.createElement('div', { className: 'vtt-sheet-box h-100' });
    hdBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        children: ['Dados de Vida', DomHelper.createElement('span', { className: 'vtt-badge vtt-badge-neutral', text: hitDieType.toUpperCase() })]
      })
    );
    hdBox.appendChild(
      DomHelper.createElement('div', {
        className: 'd-flex align-items-center justify-content-between gap-2',
        children: [
          DomHelper.createElement('strong', {
            className: 'h5 mb-0',
            text: `${hitDiceCurrent} / ${hitDiceTotal}`
          }),
          canModify
            ? DomHelper.createElement('div', {
                className: 'd-flex gap-1',
                children: [
                  this.smallActionBtn('-', 'Gastar 1 Dado de Vida', () => {
                    if (hitDiceCurrent <= 0) return;
                    void this.patchCharacter(char, { hitDiceCurrent: hitDiceCurrent - 1 });
                  }),
                  this.smallActionBtn('+', 'Recuperar 1 Dado de Vida', () => {
                    if (hitDiceCurrent >= hitDiceTotal) return;
                    void this.patchCharacter(char, { hitDiceCurrent: hitDiceCurrent + 1 });
                  }),
                  this.smallActionBtn('Rolar', `Rolar 1${hitDieType} + CON`, () => {
                    const sides = Number(hitDieType.replace(/\D/g, '')) || 8;
                    const conMod = DomHelper.getAbilityModifier(char.constitution);
                    const roll = DomHelper.rollDice(sides, 1, conMod);
                    roll.label = `${char.name} • Dado de Vida`;
                    roll.visibility = char.rollVisibility ?? 'public';
                    this.onRoll?.(roll);
                    DomHelper.showToast(`Dado de Vida (${hitDieType}): ${roll.total} (dado ${roll.rolls[0]}, CON ${conMod >= 0 ? `+${conMod}` : conMod})`, 'info');
                  })
                ]
              })
            : null
        ]
      })
    );
    hitDiceCol.appendChild(hdBox);

    const deathCol = DomHelper.createElement('div', { className: 'col-12 col-sm-6' });
    const succ = Math.max(0, Math.min(3, char.deathSavesSuccess ?? 0));
    const fail = Math.max(0, Math.min(3, char.deathSavesFail ?? 0));
    const deathBox = DomHelper.createElement('div', { className: 'vtt-sheet-box h-100' });
    deathBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        children: [
          'Testes c/ Morte',
          canModify
            ? this.smallActionBtn('Rolar', 'Rolar Teste contra a Morte (1 nat = 2 falhas / 20 nat = +1 PV)', () => {
                const roll = this.triggerSheetRoll(char, 'Teste contra a Morte', 0);
                if (roll.isNatural20) {
                  void this.patchCharacter(
                    char,
                    { hpCurrent: 1, deathSavesSuccess: 0, deathSavesFail: 0 },
                    '20 natural! Recupera 1 PV e zera testes contra a morte.'
                  );
                } else if (roll.isNatural1) {
                  void this.patchCharacter(char, { deathSavesFail: Math.min(3, fail + 2) });
                } else if (roll.total >= 10) {
                  void this.patchCharacter(char, { deathSavesSuccess: Math.min(3, succ + 1) });
                } else {
                  void this.patchCharacter(char, { deathSavesFail: Math.min(3, fail + 1) });
                }
              })
            : null
        ]
      })
    );

    const buildDots = (count: number, kind: 'success' | 'fail'): HTMLElement => {
      const wrap = DomHelper.createElement('div', { className: 'd-flex gap-1' });
      for (let i = 1; i <= 3; i++) {
        const dot = DomHelper.createElement('button', {
          className: `vtt-sheet-death-dot ${i <= count ? (kind === 'success' ? 'is-success' : 'is-fail') : ''}`,
          attrs: { type: 'button', title: `${kind === 'success' ? 'Sucesso' : 'Falha'} ${i}` }
        });
        dot.addEventListener('click', () => {
          if (!canModify) return;
          const nextVal = i === count ? i - 1 : i;
          void this.patchCharacter(
            char,
            kind === 'success' ? { deathSavesSuccess: nextVal } : { deathSavesFail: nextVal }
          );
        });
        wrap.appendChild(dot);
      }
      return wrap;
    };

    deathBox.append(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-death-row mb-1',
        children: ['Sucessos', buildDots(succ, 'success')]
      }),
      DomHelper.createElement('div', {
        className: 'vtt-sheet-death-row',
        children: ['Falhas', buildDots(fail, 'fail')]
      })
    );
    deathCol.appendChild(deathBox);

    vitalityRow.append(hitDiceCol, deathCol);
    col.appendChild(vitalityRow);

    // Bloco preparado para Sprint 4 (Ataques & Conjuração)
    const attacksBox = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    attacksBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        children: [
          'Ataques & Conjuração',
          DomHelper.createElement('span', { className: 'vtt-badge vtt-badge-neutral', text: 'Sprint 4' })
        ]
      })
    );
    attacksBox.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall vtt-muted',
        text: 'Lista compacta configurável (engrenagem), modificador global de dano e descansos curto/longo serão ativados na Sprint 4.'
      })
    );
    col.appendChild(attacksBox);

    return col;
  }

  private buildRightColumn(char: CharacterDTO, canModify: boolean): HTMLElement {
    const col = DomHelper.createElement('div', { className: 'vtt-sheet-col vtt-sheet-col-right' });

    const traitPairs: Array<[string, 'personalityTraits' | 'ideals' | 'bonds' | 'flaws', string]> = [
      ['Traços de Personalidade', 'personalityTraits', char.personalityTraits ?? ''],
      ['Ideais', 'ideals', char.ideals ?? ''],
      ['Vínculos', 'bonds', char.bonds ?? ''],
      ['Defeitos', 'flaws', char.flaws ?? '']
    ];

    for (const [label, key, value] of traitPairs) {
      const box = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
      box.appendChild(DomHelper.createElement('div', { className: 'vtt-sheet-box-title', text: label }));
      if (canModify) {
        const ta = DomHelper.createElement('textarea', {
          className: 'form-control form-control-sm xsmall',
          attrs: { rows: '2', maxlength: '2000', placeholder: `Registrar ${label.toLowerCase()}...` }
        });
        ta.value = value;
        const saveBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall mt-1',
          attrs: { type: 'button' },
          text: 'Salvar'
        });
        saveBtn.addEventListener('click', () => {
          void this.patchCharacter(char, { [key]: ta.value }, `${label} salvo!`);
        });
        box.append(ta, saveBtn);
      } else {
        box.appendChild(
          DomHelper.createElement('div', {
            className: 'xsmall rpg-pre vtt-muted',
            text: value || '—'
          })
        );
      }
      col.appendChild(box);
    }

    const rdBox = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    rdBox.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        text: 'Anotações & RD'
      })
    );
    rdBox.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall rpg-pre vtt-muted',
        text: char.notes || 'Sem anotações adicionais.'
      })
    );
    col.appendChild(rdBox);

    return col;
  }

  private buildBioTabPanel(char: CharacterDTO, canModify: boolean): HTMLElement {
    const box = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    box.appendChild(
      DomHelper.createElement('div', { className: 'vtt-sheet-box-title', text: 'História / Lore do Personagem' })
    );
    if (canModify) {
      const ta = DomHelper.createElement('textarea', {
        className: 'form-control form-control-sm',
        attrs: { rows: '8', maxlength: '10000', placeholder: 'Escreva a história, origem e segredos...' }
      });
      ta.value = char.lore ?? '';
      const saveBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm mt-2',
        attrs: { type: 'button' },
        text: 'Salvar História'
      });
      saveBtn.addEventListener('click', () => {
        void this.patchCharacter(char, { lore: ta.value }, 'História salva!');
      });
      box.append(ta, saveBtn);
    } else {
      box.appendChild(
        DomHelper.createElement('div', { className: 'small rpg-pre', text: char.lore || 'Sem história registrada.' })
      );
    }
    return box;
  }

  private buildSpellsPlaceholderPanel(char: CharacterDTO): HTMLElement {
    void char;
    return DomHelper.createEmptyState(
      'bi-stars',
      'Grimório & Magias',
      'A gestão completa de espaços de magia, preparação, concentração e importação do SRD offline será entregue na Sprint 4.'
    );
  }

  private buildSecondaryQuickPanel(char: CharacterDTO, canModify: boolean): HTMLElement {
    const info = QUICK_NAV_ITEMS.find((i) => i.key === this.activeQuickTab);
    if (this.activeQuickTab === 'lore') {
      return this.buildBioTabPanel(char, canModify);
    }
    if (this.activeQuickTab === 'notes') {
      const box = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
      box.appendChild(DomHelper.createElement('div', { className: 'vtt-sheet-box-title', text: 'Anotações da Ficha' }));
      if (canModify) {
        const ta = DomHelper.createElement('textarea', {
          className: 'form-control form-control-sm',
          attrs: { rows: '6', maxlength: '3000' }
        });
        ta.value = char.notes;
        const saveBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-gold btn-sm mt-2',
          attrs: { type: 'button' },
          text: 'Salvar Anotações'
        });
        saveBtn.addEventListener('click', () => {
          void this.patchCharacter(char, { notes: ta.value }, 'Anotações salvas!');
        });
        box.append(ta, saveBtn);
      } else {
        box.appendChild(DomHelper.createElement('div', { className: 'small rpg-pre', text: char.notes || '—' }));
      }
      return box;
    }
    return DomHelper.createEmptyState(
      info?.icon ?? 'bi-folder2-open',
      info?.label ?? 'Seção',
      'Esta seção complementar da ficha já possui suporte no banco de dados e será habilitada com edição completa na Sprint 4.'
    );
  }

  private buildInlineInventoryPanel(char: CharacterDTO, canModify: boolean): HTMLElement {
    const card = DomHelper.createElement('div', { className: 'vtt-sheet-box' });
    const items = char.items ?? [];
    const totalWeight = items.reduce((acc, item) => acc + item.quantity * item.weight, 0);
    const capacity = char.strength * 15;

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-sheet-box-title',
        children: [
          `Inventário (${items.length} item(ns))`,
          DomHelper.createElement('span', {
            className: 'xsmall vtt-muted fw-normal',
            text: `Carga: ${totalWeight.toFixed(2)} / ${capacity} lb`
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
        this.field('Item', itemNameIn, 'col-12 col-md-4'),
        this.field('Categoria', itemCatIn, 'col-6 col-md-2'),
        this.field('Qtd', itemQtyIn, 'col-3 col-md-1'),
        this.field('Peso (lb)', itemWeightIn, 'col-3 col-md-2'),
        this.field('Descrição', itemDescIn, 'col-12 col-md-3')
      );
      itemForm.appendChild(
        DomHelper.createElement('div', {
          className: 'col-12',
          children: [
            DomHelper.createElement('button', {
              className: 'btn btn-vtt-gold-outline btn-sm',
              attrs: { type: 'submit' },
              children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Adicionar Item']
            })
          ]
        })
      );
      itemForm.addEventListener('submit', (e) => {
        e.preventDefault();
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
        DomHelper.createElement('div', { className: 'xsmall vtt-muted', text: 'Nenhum item na mochila.' })
      );
      return card;
    }

    const list = DomHelper.createElement('div', { className: 'vstack gap-2' });
    for (const item of items) {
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
                text: `${item.category} • ${item.weight} lb/un${item.description ? ` • ${item.description}` : ''}`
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
        row.appendChild(delBtn);
      }
      list.appendChild(row);
    }
    card.appendChild(list);
    return card;
  }

  private smallActionBtn(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm py-0 px-2 xsmall',
      attrs: { type: 'button', title },
      text: label
    });
    btn.addEventListener('click', onClick);
    return btn;
  }

  private buildFilterBar(): HTMLElement {
    const bar = DomHelper.createElement('div', {
      className: 'vtt-card p-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2'
    });

    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'search', placeholder: 'Filtrar por nome, raça, classe ou jogador...' }
    });
    input.style.maxWidth = '340px';
    input.value = this.searchFilter;

    input.addEventListener('input', () => {
      this.searchFilter = input.value;
      const listHost = this.container.querySelector('#character-cards-host');
      if (listHost && this.lastState) {
        listHost.replaceWith(this.buildCharacterCardsContainer(this.lastState));
      }
    });

    bar.append(
      input,
      DomHelper.createElement('span', {
        className: 'vtt-badge vtt-badge-neutral',
        text: `${this.characters.length} ficha(s) na campanha`
      })
    );
    return bar;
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
    const canEdit = this.canModifyCharacter(char, state);
    const profBonus = DomHelper.getProficiencyBonus(char.level);
    const expectedLevel = DomHelper.getLevelFromXp(char.xp);
    const xpInfo = DomHelper.getXpProgress(char.xp, char.level);
    const hpPercent = char.hpMax > 0 ? (char.hpCurrent / char.hpMax) * 100 : 0;

    const card = DomHelper.createElement('article', { className: 'vtt-char-card' });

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
                DomHelper.createElement('h3', { className: 'h6 fw-bold mb-0 text-truncate', text: char.name }),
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
            DomHelper.createElement('span', { className: 'vtt-badge vtt-badge-gold', text: `CA ${char.armorClass}` }),
            DomHelper.createElement('span', { className: 'vtt-badge vtt-badge-neutral', text: `Prof +${profBonus}` }),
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
              text: `${char.hpCurrent} / ${char.hpMax}${char.hpTemp ? ` (+${char.hpTemp} temp)` : ''}`
            }),
            canEdit ? this.createHpDeltaButton(char, 1) : null
          ]
        })
      ]
    });

    const vitals = DomHelper.createElement('div', {
      className: 'mb-3',
      children: [
        hpHeader,
        DomHelper.createProgressBar(hpPercent, 'hp', `PV de ${char.name}`),
        DomHelper.createElement('div', {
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
        }),
        DomHelper.createProgressBar(xpInfo.percent, 'xp', `XP de ${char.name}`)
      ]
    });

    const footer = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2 border-top border-secondary-subtle'
    });

    const leftBtns = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2' });
    const detailBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-layout-three-columns', 'me-1'), 'Abrir Ficha Completa']
    });
    detailBtn.addEventListener('click', () => {
      this.activeQuickTab = 'sheet';
      this.activeMainTab = 'BASE';
      void this.selectCharacter(char.id);
    });
    leftBtns.appendChild(detailBtn);

    if (this.onOpenInventory) {
      const invBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-backpack2', 'me-1'), 'Inventário']
      });
      invBtn.addEventListener('click', () => this.onOpenInventory?.(char.id));
      leftBtns.appendChild(invBtn);
    }

    const rightBtns = DomHelper.createElement('div', { className: 'd-flex gap-1' });
    if (canEdit) {
      const editBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button', title: 'Editar ficha' },
        children: [DomHelper.icon('bi-pencil')]
      });
      editBtn.addEventListener('click', () => {
        this.editingCharacterId = char.id;
        this.showForm = true;
        if (this.lastState) void this.render(this.lastState);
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
    card.append(header, vitals, DomHelper.createAbilityGrid(char), footer);
    return card;
  }

  private createHpDeltaButton(char: CharacterDTO, delta: number): HTMLButtonElement {
    const btn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm py-0 px-1 xsmall',
      attrs: { type: 'button', title: delta > 0 ? 'Curar +1 PV' : 'Dano -1 PV' },
      text: delta > 0 ? '+1' : '-1'
    });
    btn.addEventListener('click', () => {
      const nextHp = Math.max(0, Math.min(char.hpMax, char.hpCurrent + delta));
      if (nextHp !== char.hpCurrent) {
        void this.patchCharacter(char, { hpCurrent: nextHp });
      }
    });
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
      const opt = DomHelper.createElement('option', { text: p.name, attrs: { value: String(p.id) } });
      if (editing?.playerId === p.id) opt.selected = true;
      playerSelect.appendChild(opt);
    }

    const typeSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['pc', 'PJ (Jogador)'],
      ['npc', 'NPC']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if ((editing?.characterType ?? 'pc') === val) opt.selected = true;
      typeSelect.appendChild(opt);
    }

    const visSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['shared_players', 'Compartilhada (Grupo)'],
      ['private_gm', 'Privada (Mestre)']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if ((editing?.visibility ?? 'shared_players') === val) opt.selected = true;
      visSelect.appendChild(opt);
    }

    const nameIn = this.textInput(editing?.name ?? '', 'Ex.: Thorin Escudo de Carvalho');
    const raceIn = this.textInput(editing?.race ?? '', 'Ex.: Anão');
    const subraceIn = this.textInput(editing?.subrace ?? '', 'Ex.: da Montanha');
    subraceIn.required = false;
    const creatureTypeIn = this.textInput(editing?.creatureType ?? 'Humanoide', 'Humanoide');
    creatureTypeIn.required = false;
    const classIn = this.textInput(editing?.characterClass ?? '', 'Ex.: Guerreiro');
    const backgroundIn = this.textInput(editing?.backgroundAscendant ?? '', 'Ex.: Soldado');
    backgroundIn.required = false;
    const alignmentIn = this.textInput(editing?.alignment ?? '', 'Ex.: Leal e Bom');
    alignmentIn.required = false;
    const speedIn = this.textInput(editing?.speed ?? '9 m (30 ft)', '9 m (30 ft)');
    speedIn.required = false;

    const hitDieSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const die of ['d4', 'd6', 'd8', 'd10', 'd12', 'd20']) {
      const opt = DomHelper.createElement('option', { text: die.toUpperCase(), attrs: { value: die } });
      if ((editing?.hitDieType ?? 'd8') === die) opt.selected = true;
      hitDieSelect.appendChild(opt);
    }

    const levelIn = this.numInput(editing?.level ?? 1, 1, 20);
    const hpCurIn = this.numInput(editing?.hpCurrent ?? 12, 0, 99999);
    const hpMaxIn = this.numInput(editing?.hpMax ?? 12, 1, 99999);
    const hpTempIn = this.numInput(editing?.hpTemp ?? 0, 0, 9999);
    const acIn = this.numInput(editing?.armorClass ?? 15, 1, 99);
    const initBonusIn = this.numInput(editing?.initiativeBonus ?? 0, -20, 30);
    const xpIn = this.numInput(editing?.xp ?? 0, 0, 10000000);

    const strIn = this.numInput(editing?.strength ?? 10, 1, 30);
    const dexIn = this.numInput(editing?.dexterity ?? 10, 1, 30);
    const conIn = this.numInput(editing?.constitution ?? 10, 1, 30);
    const intIn = this.numInput(editing?.intelligence ?? 10, 1, 30);
    const wisIn = this.numInput(editing?.wisdom ?? 10, 1, 30);
    const chaIn = this.numInput(editing?.charisma ?? 10, 1, 30);

    const notesIn = DomHelper.createElement('textarea', {
      className: 'form-control form-control-sm',
      attrs: { rows: '2', maxlength: '3000', placeholder: 'Notas gerais da ficha...' }
    });
    notesIn.value = editing?.notes ?? '';

    form.append(
      this.field('Jogador', playerSelect, 'col-12 col-md-3'),
      this.field('Nome do Personagem', nameIn, 'col-12 col-md-5'),
      this.field('Tipo', typeSelect, 'col-6 col-md-2'),
      this.field('Visibilidade', visSelect, 'col-6 col-md-2'),
      this.field('Raça / Espécie', raceIn, 'col-6 col-md-3'),
      this.field('Sub-raça', subraceIn, 'col-6 col-md-3'),
      this.field('Tipo de Criatura', creatureTypeIn, 'col-6 col-md-3'),
      this.field('Classe Principal', classIn, 'col-6 col-md-3'),
      this.field('Antecedente', backgroundIn, 'col-6 col-md-3'),
      this.field('Alinhamento', alignmentIn, 'col-6 col-md-3'),
      this.field('Deslocamento', speedIn, 'col-6 col-md-3'),
      this.field('Dado de Vida', hitDieSelect, 'col-6 col-md-3'),
      this.field('Nível', levelIn, 'col-4 col-md-2'),
      this.field('CA', acIn, 'col-4 col-md-2'),
      this.field('Iniciativa (extra)', initBonusIn, 'col-4 col-md-2'),
      this.field('PV Atual', hpCurIn, 'col-4 col-md-2'),
      this.field('PV Máximo', hpMaxIn, 'col-4 col-md-2'),
      this.field('PV Temp', hpTempIn, 'col-4 col-md-2'),
      this.field('XP Acumulado', xpIn, 'col-12 col-md-4'),
      this.field('FOR', strIn, 'col-4 col-md-1'),
      this.field('DES', dexIn, 'col-4 col-md-1'),
      this.field('CON', conIn, 'col-4 col-md-1'),
      this.field('INT', intIn, 'col-4 col-md-1'),
      this.field('SAB', wisIn, 'col-4 col-md-1'),
      this.field('CAR', chaIn, 'col-4 col-md-1'),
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
      if (this.lastState) void this.render(this.lastState);
    });
    btns.appendChild(cancel);
    form.appendChild(btns);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!state.activeCampaignId) return;
      const base = editing
        ? this.buildCharacterInputFromDTO(editing)
        : ({} as Partial<CharacterInput>);
      const input: CharacterInput = {
        ...base,
        campaignId: state.activeCampaignId,
        playerId: Number(playerSelect.value),
        name: nameIn.value,
        race: raceIn.value,
        raceSpecies: raceIn.value,
        subrace: subraceIn.value,
        creatureType: creatureTypeIn.value || 'Humanoide',
        characterClass: classIn.value,
        characterType: typeSelect.value as CharacterType,
        visibility: visSelect.value as CharacterVisibility,
        backgroundAscendant: backgroundIn.value,
        alignment: alignmentIn.value,
        speed: speedIn.value || '9 m (30 ft)',
        hitDieType: hitDieSelect.value,
        level: Number(levelIn.value),
        hitDiceTotal: editing ? Math.max(Number(levelIn.value), editing.hitDiceTotal ?? 1) : Number(levelIn.value),
        hitDiceCurrent: editing ? Math.min(Number(levelIn.value), editing.hitDiceCurrent ?? Number(levelIn.value)) : Number(levelIn.value),
        hpCurrent: Number(hpCurIn.value),
        hpMax: Number(hpMaxIn.value),
        hpTemp: Number(hpTempIn.value),
        armorClass: Number(acIn.value),
        initiativeBonus: Number(initBonusIn.value),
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
      if (this.lastState) await this.render(this.lastState);
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao abrir ficha.', 'danger');
    }
  }

  private async handleSaveCharacter(input: CharacterInput): Promise<void> {
    try {
      if (this.editingCharacterId !== null) {
        this.selectedCharacter = await this.api.updateCharacter(this.editingCharacterId, input);
        this.editingCharacterId = null;
        DomHelper.showToast('Personagem atualizado!', 'success');
      } else {
        const created = await this.api.createCharacter(input);
        this.selectedCharacter = created;
        DomHelper.showToast(`Personagem "${created.name}" criado!`, 'success');
      }
      this.showForm = false;
      if (this.onDataChanged) await this.onDataChanged();
      else if (this.lastState) await this.render(this.lastState);
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao salvar ficha.', 'danger');
    }
  }

  private async handleDeleteCharacter(char: CharacterDTO): Promise<void> {
    if (!window.confirm(`Excluir o personagem "${char.name}"?`)) return;
    try {
      await this.api.deleteCharacter(char.id);
      if (this.selectedCharacter?.id === char.id) this.selectedCharacter = null;
      if (this.editingCharacterId === char.id) {
        this.editingCharacterId = null;
        this.showForm = false;
      }
      DomHelper.showToast('Personagem excluído.', 'info');
      if (this.onDataChanged) await this.onDataChanged();
      else if (this.lastState) await this.render(this.lastState);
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
      if (this.lastState) await this.render(this.lastState);
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao adicionar item.', 'danger');
    }
  }

  private async handleDeleteItem(itemId: number): Promise<void> {
    try {
      await this.api.deleteInventoryItem(itemId);
      DomHelper.showToast('Item removido.', 'info');
      if (this.lastState) await this.render(this.lastState);
    } catch (error) {
      DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao remover item.', 'danger');
    }
  }
}
