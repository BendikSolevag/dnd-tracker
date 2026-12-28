import {
  ABILITIES,
  MAX_ATTUNED_ITEMS,
  PACT_SLOTS,
  resolveClass,
  SKILLS,
  SPELL_SLOTS,
  type Ability,
  type ClassChoice,
  type ResolvedClass,
} from './constants'
import type { AbilityScores, ItemCustom } from './schemas/character'

// Everything on a sheet that is computed rather than stored (design spec 4.4):
// "store choices and state; compute everything else".

export type OverrideInput = { target: string; op: 'add' | 'set'; value: number; label: string }

export type ItemInput = ItemCustom & { quantity: number; equipped: boolean; attuned: boolean }

export type CharacterInput = {
  ruleset: '2014' | '2024'
  abilityScores: AbilityScores
  speed: number
  /**
   * In order; the first is the starting class. A class the engine does not know
   * counts towards level only, unless it carries its own hit die and spellcasting.
   */
  classes: ClassChoice[]
  skillProficiencies: string[]
  expertise: string[]
  /** Saving throw proficiencies beyond the starting class's two. */
  extraSaveProficiencies: Ability[]
  hpMaxOverride: number | null
  items: ItemInput[]
  overrides: OverrideInput[]
}

export type DerivedAttack = { name: string; toHit: number; damage: string; properties: string }

export type DerivedSpellcasting = {
  classSlug: string
  className: string
  ability: Ability
  saveDc: number
  attackBonus: number
}

export type DerivedSheet = {
  level: number
  proficiencyBonus: number
  abilities: Record<Ability, { score: number; mod: number }>
  saves: Record<Ability, { bonus: number; proficient: boolean }>
  skills: { slug: string; name: string; ability: Ability; bonus: number; proficient: boolean; expertise: boolean }[]
  passive: { perception: number; investigation: number; insight: number }
  initiative: number
  speed: number
  hpMax: number
  hitDice: { die: string; total: number }[]
  ac: { value: number; breakdown: string }
  attacks: DerivedAttack[]
  spellcasting: DerivedSpellcasting[]
  /** Slots for spell levels 1-9 from the shared (multiclass) table. */
  spellSlots: number[]
  pactSlots: { slots: number; slotLevel: number } | null
  carrying: { weight: number; capacity: number }
  attunement: { used: number; max: number }
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2)
}

export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((Math.max(1, level) - 1) / 4)
}

export function formatModifier(value: number): string {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`
}

/** Applies overrides for one target: the last `set` replaces the base, then every `add` is summed. */
export function applyOverrides(base: number, target: string, overrides: OverrideInput[]): number {
  let value = base
  for (const o of overrides) if (o.target === target && o.op === 'set') value = o.value
  for (const o of overrides) if (o.target === target && o.op === 'add') value += o.value
  return value
}

type KnownClass = { info: ResolvedClass; level: number }

function knownClasses(classes: ClassChoice[]): KnownClass[] {
  return classes.map((c) => ({ info: resolveClass(c), level: c.level }))
}

function casterLevel(classes: KnownClass[], ruleset: '2014' | '2024'): number {
  const casters = classes.filter(
    (c) => c.info.casting === 'full' || c.info.casting === 'half' || c.info.casting === 'third',
  )
  const single = casters.length === 1
  let total = 0
  for (const { info, level } of casters) {
    if (info.casting === 'full') total += level
    else if (info.casting === 'half') {
      // 2024: half-casters round up everywhere. 2014: a single-class half-caster
      // follows its own table (no slots at level 1, then rounds up); multiclassing rounds down.
      if (ruleset === '2024') total += Math.ceil(level / 2)
      else if (single) total += level < 2 ? 0 : Math.ceil(level / 2)
      else total += Math.floor(level / 2)
    } else {
      if (single) total += level < 3 ? 0 : Math.ceil(level / 3)
      else total += Math.floor(level / 3)
    }
  }
  return Math.min(20, total)
}

export function spellSlotsFor(classes: ClassChoice[], ruleset: '2014' | '2024'): number[] {
  const level = casterLevel(knownClasses(classes), ruleset)
  return level > 0 ? [...SPELL_SLOTS[level - 1]!] : Array<number>(9).fill(0)
}

function hitPointMaximum(classes: KnownClass[], conMod: number): number {
  let total = 0
  classes.forEach(({ info, level }, classIndex) => {
    if (info.hitDie === null) return
    for (let l = 1; l <= level; l++) {
      // Maximum die at character level 1; the fixed average after that.
      const fromDie = classIndex === 0 && l === 1 ? info.hitDie : info.hitDie / 2 + 1
      total += Math.max(1, fromDie + conMod)
    }
  })
  return total
}

export function deriveSheet(input: CharacterInput): DerivedSheet {
  const { overrides } = input
  const classes = knownClasses(input.classes)
  const level = Math.max(
    1,
    input.classes.reduce((sum, c) => sum + c.level, 0),
  )
  const pb = proficiencyBonus(level)

  const abilities = Object.fromEntries(
    ABILITIES.map((a) => {
      const score = applyOverrides(input.abilityScores[a], `ability:${a}`, overrides)
      return [a, { score, mod: abilityModifier(score) }]
    }),
  ) as DerivedSheet['abilities']
  const mod = (a: Ability) => abilities[a].mod

  const saveProficiencies = new Set<Ability>([...(classes[0]?.info.saves ?? []), ...input.extraSaveProficiencies])
  const saves = Object.fromEntries(
    ABILITIES.map((a) => {
      const proficient = saveProficiencies.has(a)
      return [a, { proficient, bonus: applyOverrides(mod(a) + (proficient ? pb : 0), `save:${a}`, overrides) }]
    }),
  ) as DerivedSheet['saves']

  const skills = SKILLS.map((skill) => {
    const expertise = input.expertise.includes(skill.slug)
    const proficient = expertise || input.skillProficiencies.includes(skill.slug)
    const base = mod(skill.ability) + (expertise ? pb * 2 : proficient ? pb : 0)
    return { ...skill, proficient, expertise, bonus: applyOverrides(base, `skill:${skill.slug}`, overrides) }
  })
  const passiveFor = (slug: string) =>
    applyOverrides(10 + (skills.find((s) => s.slug === slug)?.bonus ?? 0), `passive:${slug}`, overrides)

  // Armour class: worn armour or 10 + Dex, plus a shield.
  const equipped = input.items.filter((item) => item.equipped && item.quantity > 0)
  const armor = equipped.find((item) => item.armor)
  const shield = equipped.find((item) => item.shield)
  let acBase: number
  const acParts: string[] = []
  if (armor?.armor) {
    const dex = armor.armor.dex === 'none' ? 0 : armor.armor.dex === 'max2' ? Math.min(2, mod('dex')) : mod('dex')
    acBase = armor.armor.base + dex
    acParts.push(
      `${armor.name} ${armor.armor.base}${armor.armor.dex === 'none' ? '' : ` + Dex ${formatModifier(dex)}`}`,
    )
  } else {
    acBase = 10 + mod('dex')
    acParts.push(`Unarmoured 10 + Dex ${formatModifier(mod('dex'))}`)
  }
  if (shield?.shield) {
    acBase += shield.shield.bonus
    acParts.push(`${shield.name} +${shield.shield.bonus}`)
  }
  for (const o of overrides) {
    if (o.target === 'ac') {
      acParts.push(`${o.label || 'Override'} ${o.op === 'set' ? `= ${o.value}` : formatModifier(o.value)}`)
    }
  }
  const ac = { value: applyOverrides(acBase, 'ac', overrides), breakdown: acParts.join(', ') }

  const attackOverride = applyOverrides(0, 'attack', overrides)
  const damageOverride = applyOverrides(0, 'damage', overrides)
  const attacks: DerivedAttack[] = equipped.flatMap((item) => {
    const weapon = item.weapon
    if (!weapon) return []
    const abilityMod =
      weapon.ability === 'finesse'
        ? Math.max(mod('str'), mod('dex'))
        : weapon.ability === 'dex'
          ? mod('dex')
          : mod('str')
    const damageBonus = abilityMod + weapon.bonus + damageOverride
    const damageMod = damageBonus === 0 ? '' : ` ${damageBonus > 0 ? '+' : '−'} ${Math.abs(damageBonus)}`
    return [
      {
        name: item.name,
        toHit: abilityMod + (weapon.proficient ? pb : 0) + weapon.bonus + attackOverride,
        damage: `${weapon.damage}${damageMod}${weapon.damageType ? ` ${weapon.damageType}` : ''}`,
        properties: weapon.properties,
      },
    ]
  })

  const spellcasting: DerivedSpellcasting[] = classes.flatMap(({ info }) =>
    info.castingAbility && info.casting !== 'none'
      ? [
          {
            classSlug: info.slug,
            className: info.name,
            ability: info.castingAbility,
            saveDc: applyOverrides(8 + pb + mod(info.castingAbility), 'spell_dc', overrides),
            attackBonus: applyOverrides(pb + mod(info.castingAbility), 'spell_attack', overrides),
          },
        ]
      : [],
  )

  const warlock = classes.find((c) => c.info.casting === 'pact')

  const hitDice = new Map<string, number>()
  for (const { info, level: classLevel } of classes) {
    if (info.hitDie === null) continue
    const die = `d${info.hitDie}`
    hitDice.set(die, (hitDice.get(die) ?? 0) + classLevel)
  }

  const weight = input.items.reduce((sum, item) => sum + item.weight * item.quantity, 0)

  return {
    level,
    proficiencyBonus: pb,
    abilities,
    saves,
    skills,
    passive: {
      perception: passiveFor('perception'),
      investigation: passiveFor('investigation'),
      insight: passiveFor('insight'),
    },
    initiative: applyOverrides(mod('dex'), 'initiative', overrides),
    speed: applyOverrides(input.speed, 'speed', overrides),
    hpMax:
      input.hpMaxOverride ?? Math.max(1, applyOverrides(hitPointMaximum(classes, mod('con')), 'hp_max', overrides)),
    hitDice: [...hitDice].map(([die, total]) => ({ die, total })),
    ac,
    attacks,
    spellcasting,
    spellSlots: spellSlotsFor(input.classes, input.ruleset),
    pactSlots: warlock ? PACT_SLOTS[warlock.level - 1]! : null,
    carrying: { weight: Math.round(weight * 100) / 100, capacity: abilities.str.score * 15 },
    attunement: { used: input.items.filter((item) => item.attuned).length, max: MAX_ATTUNED_ITEMS },
  }
}
