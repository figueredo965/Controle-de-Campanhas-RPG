import type { XpProgressInfo } from '../../shared/DndRulesHelper';
import type { AbilityKey, RollMode, RollVisibility } from '../../shared/types';

export interface SheetAbilityCatalogItem {
  key: AbilityKey;
  label: string;
  shortLabel: string;
}

export interface SheetSkillCatalogItem {
  id: string;
  label: string;
  ability: AbilityKey;
}

/**
 * Catálogos espelhados de `src/shared/DndRulesHelper.ts` para manter o Renderer em ESM puro.
 */
export const SHEET_ABILITIES: readonly SheetAbilityCatalogItem[] = [
  { key: 'strength', label: 'Força', shortLabel: 'FOR' },
  { key: 'dexterity', label: 'Destreza', shortLabel: 'DES' },
  { key: 'constitution', label: 'Constituição', shortLabel: 'CON' },
  { key: 'intelligence', label: 'Inteligência', shortLabel: 'INT' },
  { key: 'wisdom', label: 'Sabedoria', shortLabel: 'SAB' },
  { key: 'charisma', label: 'Carisma', shortLabel: 'CAR' }
];

export const SHEET_SKILLS: readonly SheetSkillCatalogItem[] = [
  { id: 'acrobatics', label: 'Acrobacia', ability: 'dexterity' },
  { id: 'animal-handling', label: 'Adestrar Animais', ability: 'wisdom' },
  { id: 'arcana', label: 'Arcanismo', ability: 'intelligence' },
  { id: 'athletics', label: 'Atletismo', ability: 'strength' },
  { id: 'deception', label: 'Enganação', ability: 'charisma' },
  { id: 'history', label: 'História', ability: 'intelligence' },
  { id: 'insight', label: 'Intuição', ability: 'wisdom' },
  { id: 'intimidation', label: 'Intimidação', ability: 'charisma' },
  { id: 'investigation', label: 'Investigação', ability: 'intelligence' },
  { id: 'medicine', label: 'Medicina', ability: 'wisdom' },
  { id: 'nature', label: 'Natureza', ability: 'intelligence' },
  { id: 'perception', label: 'Percepção', ability: 'wisdom' },
  { id: 'performance', label: 'Atuação', ability: 'charisma' },
  { id: 'persuasion', label: 'Persuasão', ability: 'charisma' },
  { id: 'religion', label: 'Religião', ability: 'intelligence' },
  { id: 'sleight-of-hand', label: 'Prestidigitação', ability: 'dexterity' },
  { id: 'stealth', label: 'Furtividade', ability: 'dexterity' },
  { id: 'survival', label: 'Sobrevivência', ability: 'wisdom' }
];

/**
 * Tabela espelhada de `src/shared/DndRulesHelper.ts` para manter o Renderer em ESM puro
 * (Regra 3: apenas `import type` de `src/shared/` no Renderer).
 */
const XP_THRESHOLDS: readonly number[] = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000
];

export type ToastVariant = 'success' | 'danger' | 'warning' | 'info';

export interface CreateElementOptions {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
  children?: Array<HTMLElement | string | null | undefined>;
}

export interface DiceRollResult {
  formula: string;
  sides: number;
  count: number;
  modifier: number;
  rolls: number[];
  total: number;
  isNatural20: boolean;
  isNatural1: boolean;
  timestamp: string;
  label?: string;
  visibility?: RollVisibility;
  rollMode?: RollMode;
  chosenRoll?: number;
}

export type { XpProgressInfo };

/**
 * Utilitários DOM seguros contra XSS (exclusivamente textContent e criação programática)
 * e helpers de regras/componentes visuais para a interface VTT Bootstrap.
 */
export class DomHelper {
  public static byId<T extends HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Elemento DOM #${id} não encontrado.`);
    }
    return el as T;
  }

  public static createElement<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    options: CreateElementOptions = {}
  ): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (options.className) {
      el.className = options.className;
    }
    if (options.text !== undefined) {
      el.textContent = options.text;
    }
    if (options.attrs) {
      for (const [key, value] of Object.entries(options.attrs)) {
        el.setAttribute(key, value);
      }
    }
    if (options.children) {
      for (const child of options.children) {
        if (child === null || child === undefined) {
          continue;
        }
        if (typeof child === 'string') {
          el.appendChild(document.createTextNode(child));
        } else {
          el.appendChild(child);
        }
      }
    }
    return el;
  }

  public static icon(iconClass: string, extraClass = ''): HTMLElement {
    return DomHelper.createElement('i', {
      className: `bi ${iconClass}${extraClass ? ` ${extraClass}` : ''}`
    });
  }

  public static clear(element: HTMLElement): void {
    element.replaceChildren();
  }

  public static showToast(message: string, variant: ToastVariant = 'info'): void {
    const container = document.getElementById('toast-container');
    if (!container) {
      return;
    }

    const styleMap: Record<ToastVariant, string> = {
      success: 'border-success text-light bg-dark',
      danger: 'border-danger text-light bg-dark',
      warning: 'border-warning text-light bg-dark',
      info: 'border-secondary text-light bg-dark'
    };

    const toastEl = DomHelper.createElement('div', {
      className: `toast align-items-center ${styleMap[variant]} border show`,
      attrs: { role: 'alert', 'aria-live': 'assertive', 'aria-atomic': 'true' }
    });

    const flex = DomHelper.createElement('div', { className: 'd-flex' });
    const body = DomHelper.createElement('div', { className: 'toast-body small', text: message });
    const closeBtn = DomHelper.createElement('button', {
      className: 'btn-close btn-close-white me-2 m-auto',
      attrs: { type: 'button', 'aria-label': 'Fechar' }
    });

    closeBtn.addEventListener('click', () => toastEl.remove());
    flex.append(body, closeBtn);
    toastEl.appendChild(flex);
    container.appendChild(toastEl);

    window.setTimeout(() => {
      toastEl.remove();
    }, 4500);
  }

  public static formatDateTime(iso: string | null | undefined): string {
    if (!iso) {
      return 'Não agendada';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return iso;
    }
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(parsed);
  }

  public static formatDateOnly(iso: string | null | undefined): string {
    if (!iso) {
      return '—';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return iso;
    }
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'medium'
    }).format(parsed);
  }

  public static toDateTimeLocalValue(iso: string | null | undefined): string {
    if (!iso) {
      return '';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(
      parsed.getHours()
    )}:${pad(parsed.getMinutes())}`;
  }

  public static getAbilityModifier(score: number): number {
    return Math.floor((score - 10) / 2);
  }

  public static formatModifier(score: number): string {
    const mod = DomHelper.getAbilityModifier(score);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  }

  public static getProficiencyBonus(level: number): number {
    const safeLevel = Math.max(1, Math.min(20, Math.floor(level)));
    return Math.ceil(safeLevel / 4) + 1;
  }

  public static getLevelFromXp(xp: number): number {
    const safeXp = Math.max(0, Math.floor(xp));
    let level = 1;
    for (let i = 0; i < XP_THRESHOLDS.length; i++) {
      if (safeXp >= XP_THRESHOLDS[i]) {
        level = i + 1;
      }
    }
    return level;
  }

  public static getNextLevelXp(level: number): number | null {
    const safeLevel = Math.max(1, Math.min(20, Math.floor(level)));
    if (safeLevel >= 20) {
      return null;
    }
    return XP_THRESHOLDS[safeLevel];
  }

  public static getXpProgress(xp: number, level: number): XpProgressInfo {
    const safeLevel = Math.max(1, Math.min(20, Math.floor(level)));
    const safeXp = Math.max(0, Math.floor(xp));
    const currentFloorXp = XP_THRESHOLDS[safeLevel - 1] ?? 0;
    const nextLevelXp = DomHelper.getNextLevelXp(safeLevel);

    if (nextLevelXp === null) {
      return { currentFloorXp, nextLevelXp: null, percent: 100, remainingXp: 0 };
    }

    const span = Math.max(1, nextLevelXp - currentFloorXp);
    const gained = Math.max(0, safeXp - currentFloorXp);
    const percent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
    const remainingXp = Math.max(0, nextLevelXp - safeXp);

    return { currentFloorXp, nextLevelXp, percent, remainingXp };
  }

  public static rollDice(sides: number, count = 1, modifier = 0): DiceRollResult {
    const safeSides = Math.max(2, Math.min(1000, Math.floor(sides)));
    const safeCount = Math.max(1, Math.min(50, Math.floor(count)));
    const safeMod = Number.isFinite(modifier) ? Math.trunc(modifier) : 0;

    const rolls: number[] = [];
    for (let i = 0; i < safeCount; i++) {
      rolls.push(Math.floor(Math.random() * safeSides) + 1);
    }

    const sum = rolls.reduce((acc, value) => acc + value, 0);
    const total = sum + safeMod;
    const modText = safeMod === 0 ? '' : safeMod > 0 ? `+${safeMod}` : `${safeMod}`;
    const formula = `${safeCount}d${safeSides}${modText}`;

    return {
      formula,
      sides: safeSides,
      count: safeCount,
      modifier: safeMod,
      rolls,
      total,
      isNatural20: safeSides === 20 && safeCount === 1 && rolls[0] === 20,
      isNatural1: safeSides === 20 && safeCount === 1 && rolls[0] === 1,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
  }

  public static rollD20Check(
    label: string,
    modifier: number,
    mode: RollMode,
    visibility: RollVisibility
  ): DiceRollResult {
    const safeMod = Number.isFinite(modifier) ? Math.trunc(modifier) : 0;
    const rollOne = (): number => {
      if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return (arr[0] % 20) + 1;
      }
      return Math.floor(Math.random() * 20) + 1;
    };

    const r1 = rollOne();
    const rolls = mode === 'normal' ? [r1] : [r1, rollOne()];
    const chosenRoll =
      mode === 'advantage'
        ? Math.max(rolls[0], rolls[1])
        : mode === 'disadvantage'
          ? Math.min(rolls[0], rolls[1])
          : rolls[0];
    const modText = safeMod === 0 ? '' : safeMod > 0 ? `+${safeMod}` : `${safeMod}`;
    const modeTag =
      mode === 'advantage' ? ' (Vant)' : mode === 'disadvantage' ? ' (Desv)' : '';

    return {
      formula: `${label}: 1d20${modText}${modeTag}`,
      sides: 20,
      count: rolls.length,
      modifier: safeMod,
      rolls,
      chosenRoll,
      total: chosenRoll + safeMod,
      isNatural20: chosenRoll === 20,
      isNatural1: chosenRoll === 1,
      timestamp: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }),
      label,
      visibility,
      rollMode: mode
    };
  }

  /**
   * Rolagem avançada no Renderer (`NdXkhY`, `4d6kh3`, `1d8+1d6+4`, crítico dobrando apenas os dados)
   * com `crypto.getRandomValues`.
   */
  public static rollFormula(
    expression: string,
    label: string,
    options: { isCritical?: boolean; visibility?: RollVisibility } = {}
  ): DiceRollResult {
    const isCritical = Boolean(options.isCritical);
    const visibility: RollVisibility = options.visibility ?? 'public';
    const rollDie = (sides: number): number => {
      if (sides <= 1) return 1;
      if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return (arr[0] % sides) + 1;
      }
      return Math.floor(Math.random() * sides) + 1;
    };

    const cleaned = expression.replace(/\s+/g, '');
    if (!cleaned || !/^[+-]?[0-9dDkKhH+\-]+$/.test(cleaned)) {
      throw new Error('Expressão de dados inválida. Ex.: 1d8+4, 4d6kh3, 1d8+1d6+3.');
    }

    const tokens = cleaned.match(/[+-]?[^+-]+/g) ?? [];
    const allRolls: number[] = [];
    let total = 0;
    let flatBonus = 0;
    let firstSides = 20;

    for (const rawToken of tokens) {
      const sign = rawToken.startsWith('-') ? -1 : 1;
      const body = rawToken.replace(/^[+-]/, '');
      const diceMatch = /^(\d*)d(\d+)(?:kh(\d+))?$/i.exec(body);
      if (diceMatch) {
        const baseCount = diceMatch[1] ? Math.max(1, Math.min(50, Number(diceMatch[1]))) : 1;
        const count = isCritical ? Math.min(100, baseCount * 2) : baseCount;
        const sides = Math.max(2, Math.min(1000, Number(diceMatch[2])));
        if (allRolls.length === 0) firstSides = sides;
        const keepHighest = diceMatch[3]
          ? Math.max(1, Math.min(count, Number(diceMatch[3]) * (isCritical ? 2 : 1)))
          : count;
        const termRolls: number[] = [];
        for (let i = 0; i < count; i++) {
          const v = rollDie(sides);
          termRolls.push(v);
          allRolls.push(v);
        }
        const sorted = [...termRolls].sort((a, b) => b - a);
        const kept = keepHighest < termRolls.length ? sorted.slice(0, keepHighest) : termRolls;
        total += kept.reduce((acc, n) => acc + n, 0) * sign;
      } else if (/^\d+$/.test(body)) {
        const val = Number(body) * sign;
        flatBonus += val;
        total += val;
      } else {
        throw new Error(`Termo inválido: ${rawToken}`);
      }
    }

    return {
      formula: `${label}: ${cleaned}${isCritical ? ' (CRIT)' : ''}`,
      sides: firstSides,
      count: allRolls.length,
      modifier: flatBonus,
      rolls: allRolls.length > 0 ? allRolls : [total],
      total,
      isNatural20: isCritical,
      isNatural1: false,
      timestamp: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }),
      label,
      visibility
    };
  }

  public static getInitials(name: string): string {
    const parts = name
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) {
      return '?';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  public static getClassIcon(characterClass: string): string {
    const norm = characterClass.trim().toLowerCase();
    if (norm.includes('guerreir') || norm.includes('fighter') || norm.includes('paladin')) {
      return 'bi-shield-shaded';
    }
    if (norm.includes('mago') || norm.includes('wizard') || norm.includes('feitic') || norm.includes('sorcer') || norm.includes('brux') || norm.includes('warlock')) {
      return 'bi-stars';
    }
    if (norm.includes('clérig') || norm.includes('clerig') || norm.includes('cleric') || norm.includes('druida') || norm.includes('druid')) {
      return 'bi-heart-pulse-fill';
    }
    if (norm.includes('ladin') || norm.includes('rogue') || norm.includes('patrulh') || norm.includes('ranger')) {
      return 'bi-bullseye';
    }
    if (norm.includes('bard')) {
      return 'bi-music-note-beamed';
    }
    if (norm.includes('bárbar') || norm.includes('barbar') || norm.includes('monge') || norm.includes('monk')) {
      return 'bi-fire';
    }
    return 'bi-person-fill';
  }

  public static createSectionHeader(
    title: string,
    subtitle: string,
    iconClass: string,
    rightActions: HTMLElement[] = []
  ): HTMLElement {
    const left = DomHelper.createElement('div', {
      children: [
        DomHelper.createElement('h2', {
          className: 'h4 vtt-title text-gold mb-1 d-flex align-items-center gap-2',
          children: [DomHelper.icon(iconClass), title]
        }),
        DomHelper.createElement('p', {
          className: 'vtt-muted small mb-0',
          text: subtitle
        })
      ]
    });

    const header = DomHelper.createElement('div', {
      className: 'd-flex flex-wrap justify-content-between align-items-center mb-4 gap-2',
      children: [left]
    });

    if (rightActions.length > 0) {
      const actionsWrap = DomHelper.createElement('div', {
        className: 'd-flex flex-wrap align-items-center gap-2',
        children: rightActions
      });
      header.appendChild(actionsWrap);
    }

    return header;
  }

  public static createEmptyState(
    iconClass: string,
    title: string,
    description: string,
    actionEl?: HTMLElement
  ): HTMLElement {
    const card = DomHelper.createElement('div', {
      className: 'vtt-card p-4 text-center'
    });
    card.appendChild(
      DomHelper.createElement('div', {
        className: 'mb-2 text-gold fs-3',
        children: [DomHelper.icon(iconClass)]
      })
    );
    card.appendChild(DomHelper.createElement('div', { className: 'fw-semibold mb-1', text: title }));
    card.appendChild(
      DomHelper.createElement('p', { className: 'vtt-muted small mb-0', text: description })
    );
    if (actionEl) {
      const wrap = DomHelper.createElement('div', { className: 'mt-3', children: [actionEl] });
      card.appendChild(wrap);
    }
    return card;
  }

  public static createStatTile(
    label: string,
    value: string,
    iconClass: string,
    hint?: string
  ): HTMLElement {
    const infoChildren: Array<HTMLElement | string | null> = [
      DomHelper.createElement('div', { className: 'xsmall vtt-muted text-uppercase', text: label }),
      DomHelper.createElement('div', { className: 'fw-semibold text-truncate', text: value }),
      hint ? DomHelper.createElement('div', { className: 'xsmall vtt-muted text-truncate', text: hint }) : null
    ];

    return DomHelper.createElement('div', {
      className: 'vtt-stat-tile',
      children: [
        DomHelper.createElement('div', {
          className: 'vtt-stat-tile-icon',
          children: [DomHelper.icon(iconClass)]
        }),
        DomHelper.createElement('div', {
          className: 'min-w-0 flex-grow-1',
          children: infoChildren
        })
      ]
    });
  }

  public static createProgressBar(
    percent: number,
    variant: 'hp' | 'xp' | 'gold',
    ariaLabel?: string
  ): HTMLElement {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    const track = DomHelper.createElement('div', {
      className: 'vtt-progress-track',
      attrs: ariaLabel ? { role: 'progressbar', 'aria-label': ariaLabel, 'aria-valuenow': String(clamped) } : undefined
    });
    const fill = DomHelper.createElement('div', {
      className: `vtt-progress-fill vtt-progress-${variant}`
    });
    fill.style.width = `${clamped}%`;
    track.appendChild(fill);
    return track;
  }

  public static createAbilityGrid(scores: {
    strength: number;
    dexterity: number;
    constitution: number;
    intelligence: number;
    wisdom: number;
    charisma: number;
  }): HTMLElement {
    const grid = DomHelper.createElement('div', { className: 'row g-2' });
    const abilities: Array<[string, number]> = [
      ['FOR', scores.strength],
      ['DES', scores.dexterity],
      ['CON', scores.constitution],
      ['INT', scores.intelligence],
      ['SAB', scores.wisdom],
      ['CAR', scores.charisma]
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
      grid.appendChild(col);
    }

    return grid;
  }

  public static createSecretInputGroup(options: {
    placeholder: string;
    maxLength?: number;
    small?: boolean;
  }): { group: HTMLElement; input: HTMLInputElement } {
    const group = DomHelper.createElement('div', {
      className: `input-group${options.small === false ? '' : ' input-group-sm'}`
    });
    const input = DomHelper.createElement('input', {
      className: 'form-control',
      attrs: {
        type: 'password',
        autocomplete: 'off',
        maxlength: String(options.maxLength ?? 500),
        placeholder: options.placeholder
      }
    });
    const toggleBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline',
      attrs: { type: 'button', title: 'Mostrar ou ocultar texto digitado' },
      children: [DomHelper.icon('bi-eye')]
    });
    toggleBtn.addEventListener('click', () => {
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      DomHelper.clear(toggleBtn);
      toggleBtn.appendChild(DomHelper.icon(reveal ? 'bi-eye-slash' : 'bi-eye'));
    });

    group.append(input, toggleBtn);
    return { group, input };
  }

  public static formatApiSourceLabel(source: 'app' | 'env' | 'none'): string {
    switch (source) {
      case 'app':
        return 'Salva no App';
      case 'env':
        return 'Via .env';
      default:
        return 'Não configurada';
    }
  }

  public static getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'ATIVA':
      case 'SENT':
        return 'vtt-badge vtt-badge-success';
      case 'PLANEJAMENTO':
      case 'AGENDADA':
      case 'FALLBACK':
      case 'LINK_GENERATED':
        return 'vtt-badge vtt-badge-info';
      case 'PAUSADA':
        return 'vtt-badge vtt-badge-gold';
      case 'FAILED':
        return 'vtt-badge vtt-badge-danger';
      default:
        return 'vtt-badge vtt-badge-neutral';
    }
  }
}
