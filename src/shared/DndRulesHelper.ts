import { CurrencyConversionDTO } from './types';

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
}
