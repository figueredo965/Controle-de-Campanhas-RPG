import crypto from 'crypto';
import {
  AbilityKey,
  CharacterCoins,
  CharacterResourceEntry,
  CharacterSaveEntry,
  CharacterSkillEntry,
  CharacterSpellSlotEntry,
  CurrencyConversionDTO,
  SkillProficiencyLevel
} from './types';

/**
 * Tabela oficial de XP mínimo por nível no D&D 5e (níveis 1 a 20).
 */
const DND_5E_XP_THRESHOLDS: readonly number[] = [
  0,      // Nível 1
  300,    // Nível 2
  900,    // Nível 3
  2700,   // Nível 4
  6500,   // Nível 5
  14000,  // Nível 6
  23000,  // Nível 7
  34000,  // Nível 8
  48000,  // Nível 9
  64000,  // Nível 10
  85000,  // Nível 11
  100000, // Nível 12
  120000, // Nível 13
  140000, // Nível 14
  165000, // Nível 15
  195000, // Nível 16
  225000, // Nível 17
  265000, // Nível 18
  305000, // Nível 19
  355000  // Nível 20
];

export interface AbilityCatalogEntry {
  key: AbilityKey;
  label: string;
  shortLabel: string;
}

export interface SkillCatalogEntry {
  id: string;
  label: string;
  ability: AbilityKey;
}

export const DND_5E_ABILITIES: readonly AbilityCatalogEntry[] = [
  { key: 'strength', label: 'Força', shortLabel: 'FOR' },
  { key: 'dexterity', label: 'Destreza', shortLabel: 'DES' },
  { key: 'constitution', label: 'Constituição', shortLabel: 'CON' },
  { key: 'intelligence', label: 'Inteligência', shortLabel: 'INT' },
  { key: 'wisdom', label: 'Sabedoria', shortLabel: 'SAB' },
  { key: 'charisma', label: 'Carisma', shortLabel: 'CAR' }
];

export const DND_5E_SKILLS: readonly SkillCatalogEntry[] = [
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

export interface DamageApplicationResult {
  hpCurrent: number;
  hpTemp: number;
  absorbedByTemp: number;
  appliedToHp: number;
}

export interface XpProgressInfo {
  currentFloorXp: number;
  nextLevelXp: number | null;
  percent: number;
  remainingXp: number;
}

/**
 * Regras matemáticas e utilitárias de D&D 5e compartilhadas entre Main e Renderer.
 */
export class DndRulesHelper {
  public static getAbilityModifier(score: number): number {
    return Math.floor((score - 10) / 2);
  }

  public static formatAbilityModifier(score: number): string {
    const mod = this.getAbilityModifier(score);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  }

  public static getProficiencyBonus(level: number): number {
    const safeLevel = Math.max(1, Math.min(20, Math.floor(level)));
    return Math.ceil(safeLevel / 4) + 1;
  }

  public static getLevelFromXp(xp: number): number {
    const safeXp = Math.max(0, Math.floor(xp));
    let level = 1;
    for (let i = 0; i < DND_5E_XP_THRESHOLDS.length; i++) {
      if (safeXp >= DND_5E_XP_THRESHOLDS[i]) {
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
    return DND_5E_XP_THRESHOLDS[safeLevel];
  }

  public static getXpProgress(xp: number, level: number): XpProgressInfo {
    const safeLevel = Math.max(1, Math.min(20, Math.floor(level)));
    const safeXp = Math.max(0, Math.floor(xp));
    const currentFloorXp = DND_5E_XP_THRESHOLDS[safeLevel - 1] ?? 0;
    const nextLevelXp = this.getNextLevelXp(safeLevel);

    if (nextLevelXp === null) {
      return { currentFloorXp, nextLevelXp: null, percent: 100, remainingXp: 0 };
    }

    const span = Math.max(1, nextLevelXp - currentFloorXp);
    const gained = Math.max(0, safeXp - currentFloorXp);
    const percent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
    const remainingXp = Math.max(0, nextLevelXp - safeXp);

    return { currentFloorXp, nextLevelXp, percent, remainingXp };
  }

  /**
   * Converte moedas de D&D 5e:
   * 1 PP = 10 GP | 1 GP = 2 EP = 10 SP = 100 CP
   */
  public static convertCoins(
    pp: number,
    gp: number,
    ep: number,
    sp: number,
    cp: number
  ): CurrencyConversionDTO {
    const safe = (v: number): number => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    const nPp = safe(pp);
    const nGp = safe(gp);
    const nEp = safe(ep);
    const nSp = safe(sp);
    const nCp = safe(cp);

    const totalCopper = nPp * 1000 + nGp * 100 + nEp * 50 + nSp * 10 + nCp;
    const totalGold = Number((totalCopper / 100).toFixed(2));

    return {
      pp: nPp,
      gp: nGp,
      ep: nEp,
      sp: nSp,
      cp: nCp,
      totalCopper,
      totalGold
    };
  }

  public static createDefaultSavingThrows(): CharacterSaveEntry[] {
    return DND_5E_ABILITIES.map((ability) => ({
      ability: ability.key,
      proficient: false,
      bonus: 0
    }));
  }

  public static createDefaultSkills(): CharacterSkillEntry[] {
    return DND_5E_SKILLS.map((skill) => ({
      id: skill.id,
      label: skill.label,
      ability: skill.ability,
      proficiency: 'none',
      bonus: 0
    }));
  }

  public static getSavingThrowBonus(
    abilityScore: number,
    level: number,
    proficient: boolean,
    extraBonus = 0
  ): number {
    const mod = this.getAbilityModifier(abilityScore);
    const prof = proficient ? this.getProficiencyBonus(level) : 0;
    const safeExtra = Number.isFinite(extraBonus) ? Math.trunc(extraBonus) : 0;
    return mod + prof + safeExtra;
  }

  public static getSkillBonus(
    abilityScore: number,
    level: number,
    proficiency: SkillProficiencyLevel,
    extraBonus = 0
  ): number {
    const mod = this.getAbilityModifier(abilityScore);
    const profBase = this.getProficiencyBonus(level);
    const prof =
      proficiency === 'expertise'
        ? profBase * 2
        : proficiency === 'proficient'
          ? profBase
          : 0;
    const safeExtra = Number.isFinite(extraBonus) ? Math.trunc(extraBonus) : 0;
    return mod + prof + safeExtra;
  }

  public static getPassivePerception(
    wisdomScore: number,
    level: number,
    perceptionProficiency: SkillProficiencyLevel,
    extraBonus = 0
  ): number {
    return 10 + this.getSkillBonus(wisdomScore, level, perceptionProficiency, extraBonus);
  }

  public static getInitiativeBonus(dexterityScore: number, miscBonus = 0): number {
    const safeMisc = Number.isFinite(miscBonus) ? Math.trunc(miscBonus) : 0;
    return this.getAbilityModifier(dexterityScore) + safeMisc;
  }

  /**
   * Aplica dano seguindo D&D 5e: PV temporário absorve dano antes do PV atual.
   */
  public static applyDamage(
    hpCurrent: number,
    hpTemp: number,
    amount: number
  ): DamageApplicationResult {
    const safeCurrent = Math.max(0, Math.floor(hpCurrent));
    const safeTemp = Math.max(0, Math.floor(hpTemp));
    const safeAmount = Math.max(0, Math.floor(amount));

    const absorbedByTemp = Math.min(safeTemp, safeAmount);
    const remainingDamage = safeAmount - absorbedByTemp;
    const nextTemp = safeTemp - absorbedByTemp;
    const nextHp = Math.max(0, safeCurrent - remainingDamage);
    const appliedToHp = safeCurrent - nextHp;

    return {
      hpCurrent: nextHp,
      hpTemp: nextTemp,
      absorbedByTemp,
      appliedToHp
    };
  }

  public static applyHealing(hpCurrent: number, hpMax: number, amount: number): number {
    const safeCurrent = Math.max(0, Math.floor(hpCurrent));
    const safeMax = Math.max(1, Math.floor(hpMax));
    const safeAmount = Math.max(0, Math.floor(amount));
    return Math.min(safeMax, safeCurrent + safeAmount);
  }

  public static formatSignedNumber(value: number): string {
    const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
    return safe >= 0 ? `+${safe}` : `${safe}`;
  }

  /**
   * Calcula o peso total das moedas no padrão D&D 5e (50 moedas = 1 lb).
   */
  public static getCoinsWeight(coins: Partial<CharacterCoins> | undefined): number {
    if (!coins) {
      return 0;
    }
    const totalCount =
      Math.max(0, Math.floor(coins.pp ?? 0)) +
      Math.max(0, Math.floor(coins.gp ?? 0)) +
      Math.max(0, Math.floor(coins.ep ?? 0)) +
      Math.max(0, Math.floor(coins.sp ?? 0)) +
      Math.max(0, Math.floor(coins.cp ?? 0));
    return Number((totalCount / 50).toFixed(2));
  }

  /**
   * Capacidade de carga (15 × FOR × multiplicador de tamanho / Powerful Build).
   */
  public static getCarryCapacity(strength: number, carryMultiplier = 1): number {
    const safeStr = Math.max(1, Math.floor(strength));
    const safeMult = Number.isFinite(carryMultiplier) && carryMultiplier > 0 ? carryMultiplier : 1;
    return Number((safeStr * 15 * safeMult).toFixed(2));
  }

  /**
   * Avalia uma expressão de dados avançada (`NdXkhY`, `4d6kh3`, `1d8+1d6+4`, `2d6-1`),
   * utilizando `crypto.randomInt` e dobrando apenas os dados em acerto crítico.
   */
  public static evaluateDiceExpression(
    expression: string,
    options: { isCritical?: boolean; rng?: (sides: number) => number } = {}
  ): {
    formula: string;
    total: number;
    terms: Array<{ token: string; rolls: number[]; kept: number[]; subtotal: number }>;
    flatBonus: number;
    isCritical: boolean;
  } {
    const isCritical = Boolean(options.isCritical);
    const rollDie =
      options.rng ??
      ((sides: number): number => {
        if (sides <= 1) return 1;
        return crypto.randomInt(1, sides + 1);
      });

    const cleaned = String(expression ?? '').replace(/\s+/g, '');
    if (!cleaned || cleaned.length > 160 || !/^[+-]?[0-9dDkKhH+\-]+$/.test(cleaned)) {
      throw new Error('Expressão de dados inválida. Ex.: 1d8+4, 4d6kh3, 1d8+1d6+3.');
    }

    const tokens = cleaned.match(/[+-]?[^+-]+/g) ?? [];
    if (tokens.length === 0) {
      throw new Error('Expressão de dados vazia.');
    }

    const terms: Array<{ token: string; rolls: number[]; kept: number[]; subtotal: number }> = [];
    let flatBonus = 0;
    let total = 0;

    for (const rawToken of tokens) {
      const sign = rawToken.startsWith('-') ? -1 : 1;
      const body = rawToken.replace(/^[+-]/, '');

      const diceMatch = /^(\d*)d(\d+)(?:kh(\d+))?$/i.exec(body);
      if (diceMatch) {
        const baseCount = diceMatch[1] ? Math.max(1, Math.min(50, Number(diceMatch[1]))) : 1;
        const count = isCritical ? Math.min(100, baseCount * 2) : baseCount;
        const sides = Math.max(2, Math.min(1000, Number(diceMatch[2])));
        const keepHighest = diceMatch[3]
          ? Math.max(1, Math.min(count, Number(diceMatch[3]) * (isCritical ? 2 : 1)))
          : count;

        const rolls: number[] = [];
        for (let i = 0; i < count; i++) {
          rolls.push(rollDie(sides));
        }

        const sortedDesc = [...rolls].sort((a, b) => b - a);
        const kept = keepHighest < rolls.length ? sortedDesc.slice(0, keepHighest) : rolls;
        const subtotal = kept.reduce((acc, n) => acc + n, 0) * sign;
        total += subtotal;
        terms.push({ token: rawToken, rolls, kept, subtotal });
      } else if (/^\d+$/.test(body)) {
        const val = Number(body) * sign;
        flatBonus += val;
        total += val;
      } else {
        throw new Error(`Termo inválido na fórmula: "${rawToken}".`);
      }
    }

    return { formula: cleaned, total, terms, flatBonus, isCritical };
  }

  /**
   * Calcula o resultado de Descanso Curto ou Longo para D&D 5e (2014) ou D&D 5.5 (2024).
   */
  public static computeRestRecovery(params: {
    kind: 'short' | 'long';
    edition: '5e' | '5.5';
    hpCurrent: number;
    hpMax: number;
    hitDiceCurrent: number;
    hitDiceTotal: number;
    resources: readonly CharacterResourceEntry[];
    spellSlots: readonly CharacterSpellSlotEntry[];
  }): {
    hpCurrent: number;
    hpTemp: number;
    hitDiceCurrent: number;
    deathSavesSuccess: number;
    deathSavesFail: number;
    resources: CharacterResourceEntry[];
    spellSlots: CharacterSpellSlotEntry[];
  } {
    if (params.kind === 'short') {
      return {
        hpCurrent: params.hpCurrent,
        hpTemp: 0,
        hitDiceCurrent: params.hitDiceCurrent,
        deathSavesSuccess: 0,
        deathSavesFail: 0,
        resources: params.resources.map((r) =>
          r.recharge === 'short_rest' ? { ...r, current: r.max } : { ...r }
        ),
        spellSlots: params.spellSlots.map((s) => ({ ...s }))
      };
    }

    // Descanso Longo:
    // - 5e (2014): recupera metade do total de Dados de Vida (mín. 1)
    // - 5.5 (2024): recupera TODOS os Dados de Vida
    const recoveredDice =
      params.edition === '5.5'
        ? params.hitDiceTotal
        : Math.min(
            params.hitDiceTotal,
            params.hitDiceCurrent + Math.max(1, Math.floor(params.hitDiceTotal / 2))
          );

    return {
      hpCurrent: params.hpMax,
      hpTemp: 0,
      hitDiceCurrent: recoveredDice,
      deathSavesSuccess: 0,
      deathSavesFail: 0,
      resources: params.resources.map((r) =>
        r.recharge === 'short_rest' || r.recharge === 'long_rest'
          ? { ...r, current: r.max }
          : { ...r }
      ),
      spellSlots: params.spellSlots.map((s) => ({ ...s, current: s.max }))
    };
  }
}
