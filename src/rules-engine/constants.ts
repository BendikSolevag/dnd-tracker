// Game constants for the core maths (design spec 4.6). These are plain facts
// from the System Reference Documents (SRD 5.1 / 5.2.1, CC-BY-4.0).

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Ability = (typeof ABILITIES)[number]

export const ABILITY_NAMES: Record<Ability, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
}

export const SKILLS = [
  { slug: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { slug: 'animal-handling', name: 'Animal Handling', ability: 'wis' },
  { slug: 'arcana', name: 'Arcana', ability: 'int' },
  { slug: 'athletics', name: 'Athletics', ability: 'str' },
  { slug: 'deception', name: 'Deception', ability: 'cha' },
  { slug: 'history', name: 'History', ability: 'int' },
  { slug: 'insight', name: 'Insight', ability: 'wis' },
  { slug: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { slug: 'investigation', name: 'Investigation', ability: 'int' },
  { slug: 'medicine', name: 'Medicine', ability: 'wis' },
  { slug: 'nature', name: 'Nature', ability: 'int' },
  { slug: 'perception', name: 'Perception', ability: 'wis' },
  { slug: 'performance', name: 'Performance', ability: 'cha' },
  { slug: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { slug: 'religion', name: 'Religion', ability: 'int' },
  { slug: 'sleight-of-hand', name: 'Sleight of Hand', ability: 'dex' },
  { slug: 'stealth', name: 'Stealth', ability: 'dex' },
  { slug: 'survival', name: 'Survival', ability: 'wis' },
] as const satisfies readonly { slug: string; name: string; ability: Ability }[]

export type CastingType = 'full' | 'half' | 'third' | 'pact' | 'none'

export type ClassInfo = {
  slug: string
  name: string
  hitDie: 6 | 8 | 10 | 12
  saves: readonly [Ability, Ability]
  casting: CastingType
  castingAbility: Ability | null
}

export const CLASSES: readonly ClassInfo[] = [
  { slug: 'barbarian', name: 'Barbarian', hitDie: 12, saves: ['str', 'con'], casting: 'none', castingAbility: null },
  { slug: 'bard', name: 'Bard', hitDie: 8, saves: ['dex', 'cha'], casting: 'full', castingAbility: 'cha' },
  { slug: 'cleric', name: 'Cleric', hitDie: 8, saves: ['wis', 'cha'], casting: 'full', castingAbility: 'wis' },
  { slug: 'druid', name: 'Druid', hitDie: 8, saves: ['int', 'wis'], casting: 'full', castingAbility: 'wis' },
  { slug: 'fighter', name: 'Fighter', hitDie: 10, saves: ['str', 'con'], casting: 'none', castingAbility: null },
  { slug: 'monk', name: 'Monk', hitDie: 8, saves: ['str', 'dex'], casting: 'none', castingAbility: null },
  { slug: 'paladin', name: 'Paladin', hitDie: 10, saves: ['wis', 'cha'], casting: 'half', castingAbility: 'cha' },
  { slug: 'ranger', name: 'Ranger', hitDie: 10, saves: ['str', 'dex'], casting: 'half', castingAbility: 'wis' },
  { slug: 'rogue', name: 'Rogue', hitDie: 8, saves: ['dex', 'int'], casting: 'none', castingAbility: null },
  { slug: 'sorcerer', name: 'Sorcerer', hitDie: 6, saves: ['con', 'cha'], casting: 'full', castingAbility: 'cha' },
  { slug: 'warlock', name: 'Warlock', hitDie: 8, saves: ['wis', 'cha'], casting: 'pact', castingAbility: 'cha' },
  { slug: 'wizard', name: 'Wizard', hitDie: 6, saves: ['int', 'wis'], casting: 'full', castingAbility: 'int' },
]

export function classInfo(slug: string): ClassInfo | undefined {
  return CLASSES.find((c) => c.slug === slug)
}

export const HIT_DICE = [6, 8, 10, 12] as const
export type HitDie = (typeof HIT_DICE)[number]
export const CASTING_TYPES = ['none', 'full', 'half', 'third', 'pact'] as const

/**
 * A class as chosen on a character. The optional fields replace the standard
 * values: they describe a class the engine does not know (Artificer, homebrew)
 * or a subclass that adds spellcasting (Eldritch Knight, Arcane Trickster).
 */
export type ClassChoice = {
  slug: string
  level: number
  hitDie?: HitDie | null
  casting?: CastingType | null
  castingAbility?: Ability | null
}

export type ResolvedClass = {
  slug: string
  name: string
  /** Null for an unknown class with no hit die entered: it adds no hit points or hit dice. */
  hitDie: HitDie | null
  saves: readonly Ability[]
  casting: CastingType
  castingAbility: Ability | null
}

/** "Fighter" for a known class; "Blood Hunter" for the custom slug `blood-hunter`. */
export function className(slug: string): string {
  return (
    classInfo(slug)?.name ??
    slug
      .split('-')
      .filter(Boolean)
      .map((word) => word[0]!.toUpperCase() + word.slice(1))
      .join(' ')
  )
}

/** The standard class data with the character's own hit die and spellcasting applied on top. */
export function resolveClass(choice: ClassChoice): ResolvedClass {
  const info = classInfo(choice.slug)
  return {
    slug: choice.slug,
    name: className(choice.slug),
    hitDie: choice.hitDie ?? info?.hitDie ?? null,
    saves: info?.saves ?? [],
    casting: choice.casting ?? info?.casting ?? 'none',
    castingAbility: choice.castingAbility ?? info?.castingAbility ?? null,
  }
}

/** Spell slots by caster level (index 0 = caster level 1), for slot levels 1-9. */
export const SPELL_SLOTS: readonly (readonly number[])[] = [
  [2, 0, 0, 0, 0, 0, 0, 0, 0],
  [3, 0, 0, 0, 0, 0, 0, 0, 0],
  [4, 2, 0, 0, 0, 0, 0, 0, 0],
  [4, 3, 0, 0, 0, 0, 0, 0, 0],
  [4, 3, 2, 0, 0, 0, 0, 0, 0],
  [4, 3, 3, 0, 0, 0, 0, 0, 0],
  [4, 3, 3, 1, 0, 0, 0, 0, 0],
  [4, 3, 3, 2, 0, 0, 0, 0, 0],
  [4, 3, 3, 3, 1, 0, 0, 0, 0],
  [4, 3, 3, 3, 2, 0, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
]

/** Warlock Pact Magic by warlock level (index 0 = level 1). */
export const PACT_SLOTS: readonly { slots: number; slotLevel: number }[] = [
  { slots: 1, slotLevel: 1 },
  { slots: 2, slotLevel: 1 },
  { slots: 2, slotLevel: 2 },
  { slots: 2, slotLevel: 2 },
  { slots: 2, slotLevel: 3 },
  { slots: 2, slotLevel: 3 },
  { slots: 2, slotLevel: 4 },
  { slots: 2, slotLevel: 4 },
  { slots: 2, slotLevel: 5 },
  { slots: 2, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 3, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
  { slots: 4, slotLevel: 5 },
]

export const CONDITIONS = [
  'Blinded',
  'Charmed',
  'Deafened',
  'Frightened',
  'Grappled',
  'Incapacitated',
  'Invisible',
  'Paralyzed',
  'Petrified',
  'Poisoned',
  'Prone',
  'Restrained',
  'Stunned',
  'Unconscious',
] as const

export const MAX_ATTUNED_ITEMS = 3
