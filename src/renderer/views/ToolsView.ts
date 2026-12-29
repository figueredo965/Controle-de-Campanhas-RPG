import type { CurrencyConversionDTO, UserDTO } from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DiceRollResult, DomHelper } from '../utils/DomHelper.js';

interface AdvancedDiceEntry {
  mode: 'NORMAL' | 'ADVANTAGE' | 'DISADVANTAGE';
  primary: DiceRollResult;
  secondary?: DiceRollResult;
  chosenTotal: number;
  label: string;
}

/**
 * View dedicada de Ferramentas de Mesa:
 * rolador avançado de dados (fórmulas NdX+M, vantagem/desvantagem),
 * calculadora de atributos/proficiência/XP D&D 5e e conversor oficial de moedas (RF11).
 */
export class ToolsView {
  private readonly container = DomHelper.byId<HTMLDivElement>('view-tools');
  private readonly api: ApiClient;

  private rollHistory: AdvancedDiceEntry[] = [];
  private formulaInput = '1d20+5';
  private rollMode: 'NORMAL' | 'ADVANTAGE' | 'DISADVANTAGE' = 'NORMAL';
  private abilityScore = 16;
  private characterLevel = 5;
  private currentXp = 6500;
  private lastCoins: CurrencyConversionDTO | null = null;
  private lastUser: UserDTO | null = null;

  constructor(api: ApiClient) {
    this.api = api;
  }

  public async render(currentUser: UserDTO): Promise<void> {
    this.lastUser = currentUser;
    DomHelper.clear(this.container);

    this.container.appendChild(
      DomHelper.createSectionHeader(
        'Ferramentas de D&D 5e',
        'Rolador de fórmulas e vantagem/desvantagem, calculadora de regras e conversor de moedas.',
        'bi-dice-6-fill'
      )
    );

    const grid = DomHelper.createElement('div', { className: 'row g-4' });
    const leftCol = DomHelper.createElement('div', { className: 'col-12 col-xl-6 vstack gap-4' });
    const rightCol = DomHelper.createElement('div', { className: 'col-12 col-xl-6 vstack gap-4' });

    leftCol.appendChild(this.buildDiceRollerCard());
    rightCol.appendChild(this.buildRulesCalculatorCard());
    rightCol.appendChild(this.buildCoinConverterCard());

    grid.append(leftCol, rightCol);
    this.container.appendChild(grid);
  }

  private buildDiceRollerCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-dice-5-fill'), 'Rolador Avançado de Dados']
          }),
          (() => {
            const clearBtn = DomHelper.createElement('button', {
              className: 'btn btn-vtt-outline btn-sm xsmall',
              attrs: { type: 'button' },
              text: 'Limpar Histórico'
            });
            clearBtn.addEventListener('click', () => {
              this.rollHistory = [];
              if (this.lastUser) {
                void this.render(this.lastUser);
              }
            });
            return clearBtn;
          })()
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2 mb-3' });
    const formulaIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'text',
        required: 'true',
        maxlength: '24',
        placeholder: 'Ex.: 1d20+5, 2d6+3, 4d6, d100'
      }
    });
    formulaIn.value = this.formulaInput;

    const modeSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['NORMAL', 'Normal'],
      ['ADVANTAGE', 'Vantagem (Maior)'],
      ['DISADVANTAGE', 'Desvantagem (Menor)']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if (this.rollMode === val) {
        opt.selected = true;
      }
      modeSelect.appendChild(opt);
    }

    const rollBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm w-100',
      attrs: { type: 'submit' },
      children: [DomHelper.icon('bi-dice-6', 'me-1'), 'Rolar']
    });

    const fCol = DomHelper.createElement('div', { className: 'col-12 col-sm-5' });
    fCol.append(
      DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: 'Fórmula (NdX±M)' }),
      formulaIn
    );
    const mCol = DomHelper.createElement('div', { className: 'col-7 col-sm-4' });
    mCol.append(
      DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: 'Modo' }),
      modeSelect
    );
    const bCol = DomHelper.createElement('div', { className: 'col-5 col-sm-3 d-flex align-items-end' });
    bCol.appendChild(rollBtn);
    form.append(fCol, mCol, bCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.formulaInput = formulaIn.value.trim();
      this.rollMode = modeSelect.value as 'NORMAL' | 'ADVANTAGE' | 'DISADVANTAGE';
      this.executeFormulaRoll(this.formulaInput, this.rollMode);
    });

    card.appendChild(form);

    // Atalhos rápidos de dados
    const presetsRow = DomHelper.createElement('div', { className: 'd-flex flex-wrap gap-2 mb-3' });
    for (const preset of ['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '2d6+3', '1d100']) {
      const btn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm xsmall',
        attrs: { type: 'button' },
        text: preset
      });
      btn.addEventListener('click', () => {
        this.formulaInput = preset;
        this.rollMode = modeSelect.value as 'NORMAL' | 'ADVANTAGE' | 'DISADVANTAGE';
        this.executeFormulaRoll(preset, this.rollMode);
      });
      presetsRow.appendChild(btn);
    }
    card.appendChild(presetsRow);

    // Resultado em destaque e histórico
    const latest = this.rollHistory[0];
    if (latest) {
      const chosenRoll =
        latest.mode === 'ADVANTAGE' && latest.secondary
          ? latest.secondary.total > latest.primary.total
            ? latest.secondary
            : latest.primary
          : latest.mode === 'DISADVANTAGE' && latest.secondary
            ? latest.secondary.total < latest.primary.total
              ? latest.secondary
              : latest.primary
            : latest.primary;
      const isCrit = chosenRoll.isNatural20;
      const isFumble = chosenRoll.isNatural1;

      const totalClass = isCrit
        ? 'vtt-dice-total is-crit'
        : isFumble
          ? 'vtt-dice-total is-fumble'
          : 'vtt-dice-total';

      const detailLines = [
        `Rolagem 1: [${latest.primary.rolls.join(', ')}] = ${latest.primary.total}`
      ];
      if (latest.secondary) {
        detailLines.push(
          `Rolagem 2: [${latest.secondary.rolls.join(', ')}] = ${latest.secondary.total}`
        );
      }

      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-dice-result d-flex justify-content-between align-items-center gap-3 mb-3',
          children: [
            DomHelper.createElement('div', {
              className: 'min-w-0',
              children: [
                DomHelper.createElement('div', {
                  className: 'small fw-bold text-gold',
                  text: `${latest.label} • ${latest.primary.timestamp}`
                }),
                DomHelper.createElement('div', {
                  className: 'xsmall vtt-muted',
                  text: detailLines.join(' | ')
                })
              ]
            }),
            DomHelper.createElement('div', {
              className: totalClass,
              text: String(latest.chosenTotal)
            })
          ]
        })
      );

      if (this.rollHistory.length > 1) {
        const histList = DomHelper.createElement('div', { className: 'vstack gap-1' });
        for (const entry of this.rollHistory.slice(1, 10)) {
          histList.appendChild(
            DomHelper.createElement('div', {
              className: 'vtt-subcard p-2 px-3 d-flex justify-content-between align-items-center xsmall',
              children: [
                DomHelper.createElement('span', {
                  className: 'vtt-muted text-truncate',
                  text: `${entry.label} (${entry.primary.rolls.join(', ')})`
                }),
                DomHelper.createElement('strong', {
                  className: 'text-gold',
                  text: String(entry.chosenTotal)
                })
              ]
            })
          );
        }
        card.appendChild(histList);
      }
    } else {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-3 text-center xsmall vtt-muted',
          text: 'Informe uma fórmula como 1d20+5 ou clique em um dado rápido acima.'
        })
      );
    }

    return card;
  }

  private executeFormulaRoll(
    rawFormula: string,
    mode: 'NORMAL' | 'ADVANTAGE' | 'DISADVANTAGE'
  ): void {
    const match = rawFormula.replace(/\s+/g, '').match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    if (!match) {
      DomHelper.showToast('Fórmula inválida. Use o formato NdX ou NdX+M (ex.: 2d6+3).', 'warning');
      return;
    }

    const count = match[1] ? Number(match[1]) : 1;
    const sides = Number(match[2]);
    const modifier = match[3] ? Number(match[3]) : 0;

    if (count < 1 || count > 50 || sides < 2 || sides > 1000) {
      DomHelper.showToast('Use entre 1 e 50 dados, de d2 até d1000.', 'warning');
      return;
    }

    const primary = DomHelper.rollDice(sides, count, modifier);
    let secondary: DiceRollResult | undefined;
    let chosenTotal = primary.total;

    if (mode !== 'NORMAL') {
      secondary = DomHelper.rollDice(sides, count, modifier);
      chosenTotal =
        mode === 'ADVANTAGE'
          ? Math.max(primary.total, secondary.total)
          : Math.min(primary.total, secondary.total);
    }

    const modeSuffix =
      mode === 'ADVANTAGE' ? ' (Vantagem)' : mode === 'DISADVANTAGE' ? ' (Desvantagem)' : '';

    this.rollHistory = [
      {
        mode,
        primary,
        secondary,
        chosenTotal,
        label: `${primary.formula}${modeSuffix}`
      },
      ...this.rollHistory
    ].slice(0, 12);

    if (this.lastUser) {
      void this.render(this.lastUser);
    }
  }

  private buildRulesCalculatorCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-calculator'), 'Calculadora de Regras D&D 5e']
          })
        ]
      })
    );

    const row = DomHelper.createElement('div', { className: 'row g-3' });

    // Atributo -> Modificador
    const attrIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '1', max: '30', step: '1' }
    });
    attrIn.value = String(this.abilityScore);

    const attrOut = DomHelper.createElement('div', {
      className: 'vtt-subcard p-2 px-3 mt-2 d-flex justify-content-between align-items-center',
      children: [
        DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'Modificador' }),
        DomHelper.createElement('strong', {
          className: 'text-gold',
          text: DomHelper.formatModifier(this.abilityScore)
        })
      ]
    });

    attrIn.addEventListener('input', () => {
      const val = Math.max(1, Math.min(30, Number(attrIn.value) || 10));
      this.abilityScore = val;
      const strong = attrOut.querySelector('strong');
      if (strong) {
        strong.textContent = DomHelper.formatModifier(val);
      }
    });

    const attrCol = DomHelper.createElement('div', { className: 'col-12 col-sm-6' });
    attrCol.append(
      DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: 'Atributo (1–30)' }),
      attrIn,
      attrOut
    );

    // Nível -> Proficiência
    const levelIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '1', max: '20', step: '1' }
    });
    levelIn.value = String(this.characterLevel);

    const levelOut = DomHelper.createElement('div', {
      className: 'vtt-subcard p-2 px-3 mt-2 d-flex justify-content-between align-items-center',
      children: [
        DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'Bônus Proficiência' }),
        DomHelper.createElement('strong', {
          className: 'text-gold',
          text: `+${DomHelper.getProficiencyBonus(this.characterLevel)}`
        })
      ]
    });

    levelIn.addEventListener('input', () => {
      const lvl = Math.max(1, Math.min(20, Number(levelIn.value) || 1));
      this.characterLevel = lvl;
      const strong = levelOut.querySelector('strong');
      if (strong) {
        strong.textContent = `+${DomHelper.getProficiencyBonus(lvl)}`;
      }
    });

    const levelCol = DomHelper.createElement('div', { className: 'col-12 col-sm-6' });
    levelCol.append(
      DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: 'Nível (1–20)' }),
      levelIn,
      levelOut
    );

    // XP -> Nível & Próximo Marco
    const xpIn = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', max: '1000000', step: '50' }
    });
    xpIn.value = String(this.currentXp);

    const xpSummaryHost = DomHelper.createElement('div', { className: 'mt-2' });
    const updateXpPreview = (xp: number): void => {
      DomHelper.clear(xpSummaryHost);
      const lvl = DomHelper.getLevelFromXp(xp);
      const info = DomHelper.getXpProgress(xp, lvl);
      xpSummaryHost.append(
        DomHelper.createElement('div', {
          className: 'd-flex justify-content-between xsmall mb-1',
          children: [
            DomHelper.createElement('span', {
              className: 'fw-semibold text-gold',
              text: `Nível Equivalente: ${lvl} (Prof +${DomHelper.getProficiencyBonus(lvl)})`
            }),
            DomHelper.createElement('span', {
              className: 'vtt-muted',
              text: info.nextLevelXp
                ? `Faltam ${info.remainingXp.toLocaleString('pt-BR')} XP p/ Nv ${lvl + 1}`
                : 'Nível Máximo (20)'
            })
          ]
        }),
        DomHelper.createProgressBar(info.percent, 'xp', 'Progressão de XP')
      );
    };
    updateXpPreview(this.currentXp);

    xpIn.addEventListener('input', () => {
      const xp = Math.max(0, Number(xpIn.value) || 0);
      this.currentXp = xp;
      updateXpPreview(xp);
    });

    const xpCol = DomHelper.createElement('div', { className: 'col-12' });
    xpCol.append(
      DomHelper.createElement('label', {
        className: 'form-label xsmall vtt-label mb-1',
        text: 'Progressão por XP Acumulado'
      }),
      xpIn,
      xpSummaryHost
    );

    row.append(attrCol, levelCol, xpCol);
    card.appendChild(row);
    return card;
  }

  private buildCoinConverterCard(): HTMLElement {
    const card = DomHelper.createElement('section', { className: 'vtt-card p-3 p-md-4' });

    card.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-card-header',
        children: [
          DomHelper.createElement('h3', {
            className: 'h6 vtt-title text-gold mb-0 d-flex align-items-center gap-2',
            children: [DomHelper.icon('bi-coin'), 'Conversor de Moedas D&D 5e']
          })
        ]
      })
    );

    const form = DomHelper.createElement('form', { className: 'row g-2 mb-3' });
    const ppIn = this.coinInput(this.lastCoins?.pp ?? 0);
    const gpIn = this.coinInput(this.lastCoins?.gp ?? 10);
    const epIn = this.coinInput(this.lastCoins?.ep ?? 0);
    const spIn = this.coinInput(this.lastCoins?.sp ?? 0);
    const cpIn = this.coinInput(this.lastCoins?.cp ?? 0);

    for (const [lbl, el] of [
      ['PP (Platina)', ppIn],
      ['GP (Ouro)', gpIn],
      ['EP (Electro)', epIn],
      ['SP (Prata)', spIn],
      ['CP (Cobre)', cpIn]
    ] as const) {
      const col = DomHelper.createElement('div', { className: 'col-6 col-sm' });
      col.append(
        DomHelper.createElement('label', { className: 'form-label xsmall vtt-label mb-1', text: lbl }),
        el
      );
      form.appendChild(col);
    }

    const btnCol = DomHelper.createElement('div', { className: 'col-12 mt-2' });
    btnCol.appendChild(
      DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm w-100',
        attrs: { type: 'submit' },
        children: [DomHelper.icon('bi-arrow-left-right', 'me-1'), 'Converter Moedas']
      })
    );
    form.appendChild(btnCol);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        try {
          this.lastCoins = await this.api.convertCoins(
            Number(ppIn.value),
            Number(gpIn.value),
            Number(epIn.value),
            Number(spIn.value),
            Number(cpIn.value)
          );
          if (this.lastUser) {
            await this.render(this.lastUser);
          }
        } catch (error) {
          DomHelper.showToast(error instanceof Error ? error.message : 'Erro ao converter moedas.', 'danger');
        }
      })();
    });

    card.appendChild(form);

    if (this.lastCoins) {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'vtt-subcard p-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2',
          children: [
            DomHelper.createElement('span', {
              className: 'small fw-semibold text-gold',
              text: `Equivalente em Ouro: ${this.lastCoins.totalGold.toFixed(2)} PO (GP)`
            }),
            DomHelper.createElement('span', {
              className: 'xsmall vtt-muted',
              text: `${this.lastCoins.totalCopper.toLocaleString('pt-BR')} PC (CP)`
            })
          ]
        })
      );
    } else {
      card.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: '1 PP = 10 GP • 1 GP = 2 EP = 10 SP = 100 CP.'
        })
      );
    }

    return card;
  }

  private coinInput(value: number): HTMLInputElement {
    const input = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '0', step: '1' }
    });
    input.value = String(value);
    return input;
  }
}
