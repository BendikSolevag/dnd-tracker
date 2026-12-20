import { z } from 'zod'
import { ABILITIES } from '../constants'

// Shapes of the jsonb columns on a character. Every schema tolerates missing
// or malformed data by falling back to a safe default: a sheet must always open.

const score = z.number().int().min(1).max(30).catch(10)

export const abilityScoresSchema = z
  .object({ str: score, dex: score, con: score, int: score, wis: score, cha: score })
  .catch({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 })
export type AbilityScores = z.infer<typeof abilityScoresSchema>

const count = z.number().int().min(0).catch(0)

export const deathSavesSchema = z
  .object({ successes: count, failures: count })
  .catch({ successes: 0, failures: 0 })

export const currencySchema = z
  .object({ cp: count, sp: count, ep: count, gp: count, pp: count })
  .catch({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 })
export type Currency = z.infer<typeof currencySchema>

export const hitDiceSpentSchema = z.record(z.string(), count).catch({})

export const featureSchema = z.object({ name: z.string(), text: z.string().catch('') })
export type Feature = z.infer<typeof featureSchema>

export const notesSchema = z
  .object({
    features: z.array(featureSchema).catch([]),
    text: z.string().catch(''),
  })
  .catch({ features: [], text: '' })

export const armorSchema = z.object({
  /** Base armour class, e.g. 16 for chain mail. */
  base: z.number().int().min(0).max(30),
  /** How much Dexterity applies: light = full, medium = max2, heavy = none. */
  dex: z.enum(['full', 'max2', 'none']),
})

export const shieldSchema = z.object({ bonus: z.number().int().min(0).max(10).catch(2) })

export const weaponSchema = z.object({
  /** Damage dice, e.g. "1d8". */
  damage: z.string(),
  damageType: z.string().catch(''),
  /** `finesse` uses the better of Strength and Dexterity. */
  ability: z.enum(['str', 'dex', 'finesse']).catch('str'),
  proficient: z.boolean().catch(true),
  /** Magic or other flat bonus to attack and damage. */
  bonus: z.number().int().catch(0),
  /** Free text: "Versatile (1d10), Sap". */
  properties: z.string().catch(''),
})

export const itemCustomSchema = z.object({
  name: z.string().catch('Unnamed item'),
  /** Weight of one, in pounds. */
  weight: z.number().min(0).catch(0),
  armor: armorSchema.optional().catch(undefined),
  shield: shieldSchema.optional().catch(undefined),
  weapon: weaponSchema.optional().catch(undefined),
})
export type ItemCustom = z.infer<typeof itemCustomSchema>

export const spellCustomSchema = z.object({
  name: z.string().catch('Unnamed spell'),
  /** 0 = cantrip. */
  level: z.number().int().min(0).max(9).catch(0),
  school: z.string().catch(''),
  castingTime: z.string().catch(''),
  range: z.string().catch(''),
  components: z.string().catch(''),
  duration: z.string().catch(''),
  concentration: z.boolean().catch(false),
  ritual: z.boolean().catch(false),
  description: z.string().catch(''),
})
export type SpellCustom = z.infer<typeof spellCustomSchema>

export const abilityListSchema = z.array(z.enum(ABILITIES)).catch([])
export const slugListSchema = z.array(z.string()).catch([])
