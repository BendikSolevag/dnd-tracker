import { describe, expect, it } from 'vitest'
import {
  abilityModifier,
  applyOverrides,
  deriveSheet,
  proficiencyBonus,
  spellSlotsFor,
  type CharacterInput,
  type ItemInput,
} from './derive'

const item = (partial: Partial<ItemInput> & { name: string }): ItemInput => ({
  weight: 0,
  quantity: 1,
  equipped: true,
  attuned: false,
  ...partial,
})

const base: CharacterInput = {
  ruleset: '2024',
  abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  speed: 30,
  classes: [],
  skillProficiencies: [],
  expertise: [],
  extraSaveProficiencies: [],
  hpMaxOverride: null,
  items: [],
  overrides: [],
}

describe('basics', () => {
  it('ability modifiers round down', () => {
    expect([1, 8, 9, 10, 11, 15, 16, 20, 30].map(abilityModifier)).toEqual([-5, -1, -1, 0, 0, 2, 3, 5, 10])
  })

  it('proficiency bonus steps every four levels', () => {
    expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(proficiencyBonus)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
  })

  it('overrides: the last set wins, then adds apply', () => {
    const overrides = [
      { target: 'ac', op: 'add' as const, value: 1, label: '' },
      { target: 'ac', op: 'set' as const, value: 13, label: '' },
      { target: 'speed', op: 'add' as const, value: 10, label: '' },
    ]
    expect(applyOverrides(10, 'ac', overrides)).toBe(14)
    expect(applyOverrides(30, 'speed', overrides)).toBe(40)
    expect(applyOverrides(5, 'initiative', overrides)).toBe(5)
  })
})

// Martial: the sample character. Human Fighter 2, chain mail, shield, Defense style, Alert.
describe('Bryn Alder, fighter 2', () => {
  const sheet = deriveSheet({
    ...base,
    abilityScores: { str: 16, dex: 13, con: 15, int: 10, wis: 12, cha: 9 },
    classes: [{ slug: 'fighter', level: 2 }],
    skillProficiencies: ['athletics', 'intimidation', 'perception', 'survival', 'insight'],
    items: [
      item({ name: 'Chain mail', weight: 55, armor: { base: 16, dex: 'none' } }),
      item({ name: 'Shield', weight: 6, shield: { bonus: 2 } }),
      item({
        name: 'Longsword',
        weight: 3,
        weapon: { damage: '1d8', damageType: 'slashing', ability: 'str', proficient: true, bonus: 0, properties: '' },
      }),
      item({
        name: 'Handaxe',
        weight: 2,
        quantity: 2,
        weapon: { damage: '1d6', damageType: 'slashing', ability: 'str', proficient: true, bonus: 0, properties: '' },
      }),
      item({ name: 'Rope', weight: 5, equipped: false }),
    ],
    overrides: [
      { target: 'ac', op: 'add', value: 1, label: 'Defense fighting style' },
      { target: 'initiative', op: 'add', value: 2, label: 'Alert' },
    ],
  })

  it('level, proficiency and hit points', () => {
    expect(sheet.level).toBe(2)
    expect(sheet.proficiencyBonus).toBe(2)
    expect(sheet.hpMax).toBe(20) // (10 + 2) + (6 + 2)
    expect(sheet.hitDice).toEqual([{ die: 'd10', total: 2 }])
  })

  it('abilities and saves', () => {
    expect(sheet.abilities.str).toEqual({ score: 16, mod: 3 })
    expect(sheet.abilities.cha).toEqual({ score: 9, mod: -1 })
    expect(sheet.saves.str).toEqual({ bonus: 5, proficient: true })
    expect(sheet.saves.con).toEqual({ bonus: 4, proficient: true })
    expect(sheet.saves.dex).toEqual({ bonus: 1, proficient: false })
    expect(sheet.saves.cha).toEqual({ bonus: -1, proficient: false })
  })

  it('skills and passives', () => {
    const skill = (slug: string) => sheet.skills.find((s) => s.slug === slug)!.bonus
    expect(skill('athletics')).toBe(5)
    expect(skill('perception')).toBe(3)
    expect(skill('intimidation')).toBe(1)
    expect(skill('stealth')).toBe(1)
    expect(skill('arcana')).toBe(0)
    expect(sheet.passive).toEqual({ perception: 13, investigation: 10, insight: 13 })
  })

  it('armour class ignores Dexterity in heavy armour and adds shield and style', () => {
    expect(sheet.ac.value).toBe(19)
    expect(sheet.ac.breakdown).toBe('Chain mail 16, Shield +2, Defense fighting style +1')
  })

  it('initiative, attacks, carrying and spells', () => {
    expect(sheet.initiative).toBe(3)
    expect(sheet.attacks).toEqual([
      { name: 'Longsword', toHit: 5, damage: '1d8 + 3 slashing', properties: '' },
      { name: 'Handaxe', toHit: 5, damage: '1d6 + 3 slashing', properties: '' },
    ])
    expect(sheet.carrying).toEqual({ weight: 73, capacity: 240 })
    expect(sheet.spellcasting).toEqual([])
    expect(sheet.spellSlots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(sheet.pactSlots).toBeNull()
  })
})

// Full caster.
describe('wizard 5', () => {
  const sheet = deriveSheet({
    ...base,
    abilityScores: { str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
    classes: [{ slug: 'wizard', level: 5 }],
    skillProficiencies: ['arcana', 'history'],
    expertise: ['arcana'],
    items: [
      item({
        name: 'Dagger',
        weight: 1,
        weapon: { damage: '1d4', damageType: 'piercing', ability: 'finesse', proficient: true, bonus: 1, properties: '' },
      }),
      item({ name: 'Ring', attuned: true, equipped: false }),
    ],
  })

  it('derives every number', () => {
    expect(sheet.proficiencyBonus).toBe(3)
    expect(sheet.hpMax).toBe(32) // (6 + 2) + 4 × (4 + 2)
    expect(sheet.ac.value).toBe(12)
    expect(sheet.saves.int.bonus).toBe(7)
    expect(sheet.saves.wis.bonus).toBe(4)
    expect(sheet.saves.con.bonus).toBe(2)
    expect(sheet.skills.find((s) => s.slug === 'arcana')!.bonus).toBe(10) // +4 Int, expertise 2 × 3
    expect(sheet.skills.find((s) => s.slug === 'history')!.bonus).toBe(7)
    expect(sheet.spellcasting).toEqual([
      { classSlug: 'wizard', className: 'Wizard', ability: 'int', saveDc: 15, attackBonus: 7 },
    ])
    expect(sheet.spellSlots).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0])
    expect(sheet.attacks[0]).toEqual({ name: 'Dagger', toHit: 6, damage: '1d4 + 3 piercing', properties: '' })
    expect(sheet.attunement).toEqual({ used: 1, max: 3 })
    expect(sheet.carrying.capacity).toBe(120)
  })
})

// Multiclass, with pact magic alongside.
describe('paladin 2 / sorcerer 3 / warlock 1', () => {
  const sheet = deriveSheet({
    ...base,
    abilityScores: { str: 15, dex: 10, con: 14, int: 8, wis: 10, cha: 16 },
    classes: [
      { slug: 'paladin', level: 2 },
      { slug: 'sorcerer', level: 3 },
      { slug: 'warlock', level: 1 },
    ],
    extraSaveProficiencies: ['con'],
  })

  it('derives every number', () => {
    expect(sheet.level).toBe(6)
    expect(sheet.proficiencyBonus).toBe(3)
    // Paladin (10 + 2) + (6 + 2); sorcerer 3 × (4 + 2); warlock (5 + 2).
    expect(sheet.hpMax).toBe(45)
    expect(sheet.hitDice).toEqual([
      { die: 'd10', total: 2 },
      { die: 'd6', total: 3 },
      { die: 'd8', total: 1 },
    ])
    // Only the starting class grants saving throws; Con was added by hand.
    expect(sheet.saves.wis.proficient).toBe(true)
    expect(sheet.saves.cha.bonus).toBe(6)
    expect(sheet.saves.con).toEqual({ bonus: 5, proficient: true })
    // Caster level 1 (paladin 2, halved) + 3 (sorcerer) = 4. Pact magic is separate.
    expect(sheet.spellSlots).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0])
    expect(sheet.pactSlots).toEqual({ slots: 1, slotLevel: 1 })
    expect(sheet.spellcasting.map((s) => [s.classSlug, s.saveDc, s.attackBonus])).toEqual([
      ['paladin', 14, 6],
      ['sorcerer', 14, 6],
      ['warlock', 14, 6],
    ])
  })
})

describe('half-caster slots by ruleset', () => {
  it('2024 rounds up, 2014 has none at level 1 and rounds down when multiclassed', () => {
    expect(spellSlotsFor([{ slug: 'paladin', level: 1 }], '2024').slice(0, 2)).toEqual([2, 0])
    expect(spellSlotsFor([{ slug: 'paladin', level: 1 }], '2014').slice(0, 2)).toEqual([0, 0])
    expect(spellSlotsFor([{ slug: 'ranger', level: 5 }], '2014').slice(0, 3)).toEqual([4, 2, 0])
    expect(spellSlotsFor([{ slug: 'ranger', level: 5 }], '2024').slice(0, 3)).toEqual([4, 2, 0])
    // Paladin 3 / wizard 1: 2024 = 2 + 1 = 3; 2014 = 1 + 1 = 2.
    const multi = [
      { slug: 'paladin', level: 3 },
      { slug: 'wizard', level: 1 },
    ]
    expect(spellSlotsFor(multi, '2024').slice(0, 2)).toEqual([4, 2])
    expect(spellSlotsFor(multi, '2014').slice(0, 2)).toEqual([3, 0])
  })
})

describe('robustness', () => {
  it('a sheet with no class, or an unknown homebrew class, still derives', () => {
    const empty = deriveSheet(base)
    expect(empty.level).toBe(1)
    expect(empty.hpMax).toBe(1)
    expect(empty.ac.value).toBe(10)

    const homebrew = deriveSheet({ ...base, classes: [{ slug: 'blood-hunter', level: 3 }], hpMaxOverride: 27 })
    expect(homebrew.level).toBe(3)
    expect(homebrew.proficiencyBonus).toBe(2)
    expect(homebrew.hpMax).toBe(27)
  })

  it('medium armour caps Dexterity at +2', () => {
    const sheet = deriveSheet({
      ...base,
      abilityScores: { ...base.abilityScores, dex: 18 },
      items: [item({ name: 'Breastplate', armor: { base: 14, dex: 'max2' } })],
    })
    expect(sheet.ac.value).toBe(16)
  })
})

describe('custom classes and spellcasting subclasses', () => {
  it('a class the engine does not know uses the hit die and spellcasting entered for it', () => {
    const artificer = deriveSheet({
      ...base,
      abilityScores: { ...base.abilityScores, con: 14, int: 16 },
      classes: [{ slug: 'artificer', level: 3, hitDie: 8, casting: 'half', castingAbility: 'int' }],
    })
    // 8 + 2, then two levels of 5 + 2.
    expect(artificer.hpMax).toBe(24)
    expect(artificer.hitDice).toEqual([{ die: 'd8', total: 3 }])
    expect(artificer.spellSlots.slice(0, 2)).toEqual([3, 0])
    expect(artificer.spellcasting).toEqual([
      { classSlug: 'artificer', className: 'Artificer', ability: 'int', saveDc: 13, attackBonus: 5 },
    ])
    // Its saving throws are ticked by hand.
    expect(artificer.saves.con.proficient).toBe(false)
  })

  it('an Eldritch Knight is a fighter with third-caster slots', () => {
    const knight = (level: number) =>
      deriveSheet({ ...base, classes: [{ slug: 'fighter', level, casting: 'third', castingAbility: 'int' }] })
    expect(knight(2).spellSlots[0]).toBe(0)
    expect(knight(3).spellSlots.slice(0, 2)).toEqual([2, 0])
    expect(knight(7).spellSlots.slice(0, 3)).toEqual([4, 2, 0])
    expect(knight(7).spellcasting[0]?.saveDc).toBe(11)
    expect(knight(7).saves.str.proficient).toBe(true)
    expect(knight(7).hpMax).toBe(10 + 6 * 6)
  })

  it('a custom pact caster gets pact slots, and a custom hit die replaces the standard one', () => {
    const sheet = deriveSheet({
      ...base,
      classes: [
        { slug: 'wizard', level: 1, hitDie: 10 },
        { slug: 'binder', level: 3, hitDie: 8, casting: 'pact', castingAbility: 'cha' },
      ],
    })
    expect(sheet.hpMax).toBe(10 + 3 * 5)
    expect(sheet.pactSlots).toEqual({ slots: 2, slotLevel: 2 })
    expect(sheet.spellSlots[0]).toBe(2)
  })
})
