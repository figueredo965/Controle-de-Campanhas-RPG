import { SystemSchemaDTO } from '../shared/types';

const DND_5E_ATTRIBUTES = [
  { id: 'str', label: 'Força', shortLabel: 'FOR', min: 1, max: 30, defaultValue: 10, modifierFormula: 'floor((score - 10) / 2)' },
  { id: 'dex', label: 'Destreza', shortLabel: 'DES', min: 1, max: 30, defaultValue: 10, modifierFormula: 'floor((score - 10) / 2)' },
  { id: 'con', label: 'Constituição', shortLabel: 'CON', min: 1, max: 30, defaultValue: 10, modifierFormula: 'floor((score - 10) / 2)' },
  { id: 'int', label: 'Inteligência', shortLabel: 'INT', min: 1, max: 30, defaultValue: 10, modifierFormula: 'floor((score - 10) / 2)' },
  { id: 'wis', label: 'Sabedoria', shortLabel: 'SAB', min: 1, max: 30, defaultValue: 10, modifierFormula: 'floor((score - 10) / 2)' },
  { id: 'cha', label: 'Carisma', shortLabel: 'CAR', min: 1, max: 30, defaultValue: 10, modifierFormula: 'floor((score - 10) / 2)' }
];

const DND_5E_SAVING_THROWS = [
  { id: 'str_save', label: 'Força', attributeId: 'str' },
  { id: 'dex_save', label: 'Destreza', attributeId: 'dex' },
  { id: 'con_save', label: 'Constituição', attributeId: 'con' },
  { id: 'int_save', label: 'Inteligência', attributeId: 'int' },
  { id: 'wis_save', label: 'Sabedoria', attributeId: 'wis' },
  { id: 'cha_save', label: 'Carisma', attributeId: 'cha' }
];

const DND_5E_SKILLS = [
  { id: 'acrobatics', label: 'Acrobacia', attributeId: 'dex' },
  { id: 'animal_handling', label: 'Adestrar Animais', attributeId: 'wis' },
  { id: 'arcana', label: 'Arcanismo', attributeId: 'int' },
  { id: 'athletics', label: 'Atletismo', attributeId: 'str' },
  { id: 'deception', label: 'Enganação', attributeId: 'cha' },
  { id: 'history', label: 'História', attributeId: 'int' },
  { id: 'insight', label: 'Intuição', attributeId: 'wis' },
  { id: 'intimidation', label: 'Intimidação', attributeId: 'cha' },
  { id: 'investigation', label: 'Investigação', attributeId: 'int' },
  { id: 'medicine', label: 'Medicina', attributeId: 'wis' },
  { id: 'nature', label: 'Natureza', attributeId: 'int' },
  { id: 'perception', label: 'Percepção', attributeId: 'wis' },
  { id: 'performance', label: 'Atuação', attributeId: 'cha' },
  { id: 'persuasion', label: 'Persuasão', attributeId: 'cha' },
  { id: 'religion', label: 'Religião', attributeId: 'int' },
  { id: 'sleight_of_hand', label: 'Prestidigitação', attributeId: 'dex' },
  { id: 'stealth', label: 'Furtividade', attributeId: 'dex' },
  { id: 'survival', label: 'Sobrevivência', attributeId: 'wis' }
];

/**
 * 6 templates nativos pré-instalados e declarativos (sem código executável)
 * exigidos pela especificação multi-sistema da Sprint 2.
 */
export const BUILT_IN_SYSTEM_SCHEMAS: readonly SystemSchemaDTO[] = [
  {
    id: 'dnd-5e-2014',
    name: 'D&D 5e (2014)',
    version: '2014',
    isBuiltIn: true,
    source: 'builtin',
    attributes: DND_5E_ATTRIBUTES,
    savingThrows: DND_5E_SAVING_THROWS,
    skills: DND_5E_SKILLS,
    resources: [
      { id: 'hp', label: 'Pontos de Vida', shortLabel: 'PV', defaultMax: 10, min: 0, max: 99999, recharge: 'long_rest' },
      { id: 'temp_hp', label: 'Pontos de Vida Temporários', shortLabel: 'PV Temp', defaultMax: 0, min: 0, max: 99999, recharge: 'manual' },
      { id: 'hit_dice', label: 'Dados de Vida', shortLabel: 'DV', defaultMax: 1, min: 0, max: 20, recharge: 'long_rest' }
    ],
    formulas: [
      { key: 'roll_check', label: 'Teste Padrão', expression: '1d20 + mod + prof' },
      { key: 'proficiency_bonus', label: 'Bônus de Proficiência', expression: 'ceil(level / 4) + 1' },
      { key: 'passive_perception', label: 'Percepção Passiva', expression: '10 + perception_mod' },
      { key: 'initiative', label: 'Iniciativa', expression: 'dex_mod' },
      { key: 'long_rest_hit_dice', label: 'Recuperação de DV (Descanso Longo)', expression: 'max(1, floor(level / 2))' }
    ]
  },
  {
    id: 'dnd-5e-2024',
    name: 'D&D 5.5 (2024)',
    version: '2024',
    isBuiltIn: true,
    source: 'builtin',
    attributes: DND_5E_ATTRIBUTES,
    savingThrows: DND_5E_SAVING_THROWS,
    skills: DND_5E_SKILLS,
    resources: [
      { id: 'hp', label: 'Pontos de Vida', shortLabel: 'PV', defaultMax: 10, min: 0, max: 99999, recharge: 'long_rest' },
      { id: 'temp_hp', label: 'Pontos de Vida Temporários', shortLabel: 'PV Temp', defaultMax: 0, min: 0, max: 99999, recharge: 'manual' },
      { id: 'hit_dice', label: 'Dados de Vida', shortLabel: 'DV', defaultMax: 1, min: 0, max: 20, recharge: 'long_rest' },
      { id: 'heroic_inspiration', label: 'Inspiração Heroica', shortLabel: 'IH', defaultMax: 1, min: 0, max: 1, recharge: 'manual' }
    ],
    formulas: [
      { key: 'roll_check', label: 'Teste d20', expression: '1d20 + mod + prof' },
      { key: 'proficiency_bonus', label: 'Bônus de Proficiência', expression: 'ceil(level / 4) + 1' },
      { key: 'passive_perception', label: 'Percepção Passiva', expression: '10 + perception_mod' },
      { key: 'initiative', label: 'Iniciativa', expression: 'dex_mod' },
      { key: 'long_rest_hit_dice', label: 'Recuperação de DV (5.5)', expression: 'level' },
      { key: 'background_asi', label: 'Aumento por Antecedente', expression: 'plus_2_plus_1_or_3_plus_1' }
    ]
  },
  {
    id: 'tormenta20',
    name: 'Tormenta20',
    version: 'Edição Jogo do Ano',
    isBuiltIn: true,
    source: 'builtin',
    attributes: [
      { id: 'for', label: 'Força', shortLabel: 'FOR', min: -5, max: 20, defaultValue: 0, modifierFormula: 'score' },
      { id: 'des', label: 'Destreza', shortLabel: 'DES', min: -5, max: 20, defaultValue: 0, modifierFormula: 'score' },
      { id: 'con', label: 'Constituição', shortLabel: 'CON', min: -5, max: 20, defaultValue: 0, modifierFormula: 'score' },
      { id: 'int', label: 'Inteligência', shortLabel: 'INT', min: -5, max: 20, defaultValue: 0, modifierFormula: 'score' },
      { id: 'sab', label: 'Sabedoria', shortLabel: 'SAB', min: -5, max: 20, defaultValue: 0, modifierFormula: 'score' },
      { id: 'car', label: 'Carisma', shortLabel: 'CAR', min: -5, max: 20, defaultValue: 0, modifierFormula: 'score' }
    ],
    savingThrows: [
      { id: 'fortitude', label: 'Fortitude', attributeId: 'con' },
      { id: 'reflexos', label: 'Reflexos', attributeId: 'des' },
      { id: 'vontade', label: 'Vontade', attributeId: 'sab' }
    ],
    skills: [
      { id: 'acrobacia', label: 'Acrobacia', attributeId: 'des' },
      { id: 'atletismo', label: 'Atletismo', attributeId: 'for' },
      { id: 'conhecimento', label: 'Conhecimento', attributeId: 'int' },
      { id: 'diplomacia', label: 'Diplomacia', attributeId: 'car' },
      { id: 'enganacao', label: 'Enganação', attributeId: 'car' },
      { id: 'furtividade', label: 'Furtividade', attributeId: 'des' },
      { id: 'iniciativa', label: 'Iniciativa', attributeId: 'des' },
      { id: 'intimidacao', label: 'Intimidação', attributeId: 'car' },
      { id: 'intuicao', label: 'Intuição', attributeId: 'sab' },
      { id: 'investigacao', label: 'Investigação', attributeId: 'int' },
      { id: 'luta', label: 'Luta', attributeId: 'for' },
      { id: 'misticismo', label: 'Misticismo', attributeId: 'int' },
      { id: 'percepcao', label: 'Percepção', attributeId: 'sab' },
      { id: 'pontaria', label: 'Pontaria', attributeId: 'des' },
      { id: 'religiao', label: 'Religião', attributeId: 'sab' },
      { id: 'sobrevivencia', label: 'Sobrevivência', attributeId: 'sab' }
    ],
    resources: [
      { id: 'pv', label: 'Pontos de Vida', shortLabel: 'PV', defaultMax: 16, min: 0, max: 9999, recharge: 'long_rest' },
      { id: 'pm', label: 'Pontos de Mana', shortLabel: 'PM', defaultMax: 4, min: 0, max: 9999, recharge: 'long_rest' },
      { id: 'rd', label: 'Redução de Dano', shortLabel: 'RD', defaultMax: 0, min: 0, max: 999, recharge: 'manual' },
      { id: 'tibar', label: 'Tibares (T$)', shortLabel: 'T$', defaultMax: 0, min: 0, max: 9999999, recharge: 'manual' }
    ],
    formulas: [
      { key: 'roll_check', label: 'Teste de Perícia', expression: '1d20 + floor(level / 2) + attr + training' },
      { key: 'defense', label: 'Defesa', expression: '10 + des + armor + shield + bonus' },
      { key: 'half_level', label: 'Metade do Nível', expression: 'floor(level / 2)' }
    ]
  },
  {
    id: 'ordem-paranormal',
    name: 'Ordem Paranormal',
    version: '1.2',
    isBuiltIn: true,
    source: 'builtin',
    attributes: [
      { id: 'agi', label: 'Agilidade', shortLabel: 'AGI', min: 0, max: 10, defaultValue: 1, modifierFormula: 'score' },
      { id: 'for', label: 'Força', shortLabel: 'FOR', min: 0, max: 10, defaultValue: 1, modifierFormula: 'score' },
      { id: 'int', label: 'Intelecto', shortLabel: 'INT', min: 0, max: 10, defaultValue: 1, modifierFormula: 'score' },
      { id: 'pre', label: 'Presença', shortLabel: 'PRE', min: 0, max: 10, defaultValue: 1, modifierFormula: 'score' },
      { id: 'vig', label: 'Vigor', shortLabel: 'VIG', min: 0, max: 10, defaultValue: 1, modifierFormula: 'score' }
    ],
    savingThrows: [
      { id: 'fortitude', label: 'Fortitude', attributeId: 'vig' },
      { id: 'reflexos', label: 'Reflexos', attributeId: 'agi' },
      { id: 'vontade', label: 'Vontade', attributeId: 'pre' }
    ],
    skills: [
      { id: 'atletismo', label: 'Atletismo', attributeId: 'for' },
      { id: 'ciencias', label: 'Ciências', attributeId: 'int' },
      { id: 'diplomacia', label: 'Diplomacia', attributeId: 'pre' },
      { id: 'enganacao', label: 'Enganação', attributeId: 'pre' },
      { id: 'furtividade', label: 'Furtividade', attributeId: 'agi' },
      { id: 'iniciativa', label: 'Iniciativa', attributeId: 'agi' },
      { id: 'intimidacao', label: 'Intimidação', attributeId: 'pre' },
      { id: 'investigacao', label: 'Investigação', attributeId: 'int' },
      { id: 'luta', label: 'Luta', attributeId: 'for' },
      { id: 'medicina', label: 'Medicina', attributeId: 'int' },
      { id: 'ocultismo', label: 'Ocultismo', attributeId: 'int' },
      { id: 'percepcao', label: 'Percepção', attributeId: 'pre' },
      { id: 'pontaria', label: 'Pontaria', attributeId: 'agi' },
      { id: 'tecnologia', label: 'Tecnologia', attributeId: 'int' }
    ],
    resources: [
      { id: 'pv', label: 'Pontos de Vida', shortLabel: 'PV', defaultMax: 12, min: 0, max: 999, recharge: 'long_rest' },
      { id: 'pe', label: 'Pontos de Esforço', shortLabel: 'PE', defaultMax: 2, min: 0, max: 999, recharge: 'long_rest' },
      { id: 'san', label: 'Sanidade', shortLabel: 'SAN', defaultMax: 12, min: 0, max: 999, recharge: 'session' },
      { id: 'nex', label: 'Nível de Exposição Paranormal (%)', shortLabel: 'NEX', defaultMax: 5, min: 0, max: 99, recharge: 'manual' }
    ],
    formulas: [
      { key: 'roll_pool', label: 'Pool de Dados d20', expression: 'max(1, attr)d20kh1 + skill_bonus' },
      { key: 'defense', label: 'Defesa', expression: '10 + agi + equipment' },
      { key: 'dt_ritual', label: 'DT de Rituais', expression: '10 + pe_limit + pre' }
    ]
  },
  {
    id: 'vampire-v5',
    name: 'Vampiro: A Máscara (V5)',
    version: 'V5',
    isBuiltIn: true,
    source: 'builtin',
    attributes: [
      { id: 'strength', label: 'Força', shortLabel: 'FOR', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'dexterity', label: 'Destreza', shortLabel: 'DES', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'stamina', label: 'Vigor', shortLabel: 'VIG', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'charisma', label: 'Carisma', shortLabel: 'CAR', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'manipulation', label: 'Manipulação', shortLabel: 'MAN', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'composure', label: 'Autocontrole', shortLabel: 'AUT', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'intelligence', label: 'Inteligência', shortLabel: 'INT', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'wits', label: 'Raciocínio', shortLabel: 'RAC', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' },
      { id: 'resolve', label: 'Determinação', shortLabel: 'DET', min: 1, max: 5, defaultValue: 2, modifierFormula: 'score' }
    ],
    savingThrows: [],
    skills: [
      { id: 'athletics', label: 'Atletismo', attributeId: 'dexterity' },
      { id: 'brawl', label: 'Briga', attributeId: 'strength' },
      { id: 'firearms', label: 'Armas de Fogo', attributeId: 'dexterity' },
      { id: 'stealth', label: 'Furtividade', attributeId: 'dexterity' },
      { id: 'persuasion', label: 'Persuasão', attributeId: 'charisma' },
      { id: 'subterfuge', label: 'Manha/Lábia', attributeId: 'manipulation' },
      { id: 'intimidation', label: 'Intimidação', attributeId: 'charisma' },
      { id: 'awareness', label: 'Prontidão', attributeId: 'wits' },
      { id: 'investigation', label: 'Investigação', attributeId: 'intelligence' },
      { id: 'occult', label: 'Ocultismo', attributeId: 'intelligence' }
    ],
    resources: [
      { id: 'health', label: 'Vitalidade', shortLabel: 'VIT', defaultMax: 5, min: 0, max: 15, recharge: 'manual' },
      { id: 'willpower', label: 'Força de Vontade', shortLabel: 'FDV', defaultMax: 4, min: 0, max: 10, recharge: 'session' },
      { id: 'hunger', label: 'Fome', shortLabel: 'FOM', defaultMax: 5, min: 0, max: 5, recharge: 'manual' },
      { id: 'humanity', label: 'Humanidade', shortLabel: 'HUM', defaultMax: 10, min: 0, max: 10, recharge: 'manual' }
    ],
    formulas: [
      { key: 'health_max', label: 'Vitalidade Máxima', expression: 'stamina + 3' },
      { key: 'willpower_max', label: 'Força de Vontade Máxima', expression: 'composure + resolve' },
      { key: 'dice_pool', label: 'Pool d10 + Dados de Fome', expression: '(attr + skill)d10_hunger' }
    ]
  },
  {
    id: 'daggerheart',
    name: 'Daggerheart',
    version: '1.0',
    isBuiltIn: true,
    source: 'builtin',
    attributes: [
      { id: 'agility', label: 'Agilidade', shortLabel: 'AGI', min: -2, max: 6, defaultValue: 0, modifierFormula: 'score' },
      { id: 'strength', label: 'Força', shortLabel: 'FOR', min: -2, max: 6, defaultValue: 0, modifierFormula: 'score' },
      { id: 'finesse', label: 'Destreza', shortLabel: 'FIN', min: -2, max: 6, defaultValue: 0, modifierFormula: 'score' },
      { id: 'instinct', label: 'Instinto', shortLabel: 'INS', min: -2, max: 6, defaultValue: 0, modifierFormula: 'score' },
      { id: 'presence', label: 'Presença', shortLabel: 'PRE', min: -2, max: 6, defaultValue: 0, modifierFormula: 'score' },
      { id: 'knowledge', label: 'Conhecimento', shortLabel: 'CON', min: -2, max: 6, defaultValue: 0, modifierFormula: 'score' }
    ],
    savingThrows: [],
    skills: [
      { id: 'sprint_leap', label: 'Corrida / Salto', attributeId: 'agility' },
      { id: 'lift_smash', label: 'Ergue / Esmaga', attributeId: 'strength' },
      { id: 'tinker_hide', label: 'Manipular / Esconder', attributeId: 'finesse' },
      { id: 'sense_navigate', label: 'Perceber / Navegar', attributeId: 'instinct' },
      { id: 'charm_perform', label: 'Encantar / Atuar', attributeId: 'presence' },
      { id: 'recall_analyze', label: 'Recordar / Analisar', attributeId: 'knowledge' }
    ],
    resources: [
      { id: 'hp', label: 'Pontos de Vida (Slots)', shortLabel: 'HP', defaultMax: 6, min: 0, max: 20, recharge: 'long_rest' },
      { id: 'stress', label: 'Estresse', shortLabel: 'STR', defaultMax: 6, min: 0, max: 20, recharge: 'short_rest' },
      { id: 'hope', label: 'Esperança (Hope)', shortLabel: 'HOP', defaultMax: 6, min: 0, max: 6, recharge: 'manual' },
      { id: 'evasion', label: 'Evasão', shortLabel: 'EVA', defaultMax: 10, min: 1, max: 30, recharge: 'manual' },
      { id: 'armor_threshold_major', label: 'Limiar Maior', shortLabel: 'MAJ', defaultMax: 7, min: 1, max: 99, recharge: 'manual' },
      { id: 'armor_threshold_severe', label: 'Limiar Severo', shortLabel: 'SEV', defaultMax: 14, min: 1, max: 99, recharge: 'manual' }
    ],
    formulas: [
      { key: 'duality_roll', label: 'Rolagem de Dualidade', expression: '1d12_hope + 1d12_fear + trait' },
      { key: 'damage_severity', label: 'Limiares de Armadura', expression: 'threshold_minor_major_severe' }
    ]
  }
];

export function cloneBuiltInSystemSchemas(): SystemSchemaDTO[] {
  return BUILT_IN_SYSTEM_SCHEMAS.map((schema) => ({
    ...schema,
    attributes: schema.attributes.map((a) => ({ ...a })),
    savingThrows: schema.savingThrows.map((s) => ({ ...s })),
    skills: schema.skills.map((k) => ({ ...k })),
    resources: schema.resources.map((r) => ({ ...r })),
    formulas: schema.formulas.map((f) => ({ ...f }))
  }));
}
