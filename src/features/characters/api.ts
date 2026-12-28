import type { SupabaseClient } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useUser } from '@/app/auth'
import { supabase } from '@/lib/supabase'
import {
  abilityListSchema,
  abilityScoresSchema,
  ABILITIES,
  CASTING_TYPES,
  HIT_DICE,
  classInfo,
  className,
  currencySchema,
  deathSavesSchema,
  deriveSheet,
  hitDiceSpentSchema,
  itemCustomSchema,
  notesSchema,
  slugListSchema,
  spellCustomSchema,
  type Ability,
  type CastingType,
  type CharacterInput,
  type HitDie,
  type ItemCustom,
  type SpellCustom,
} from '@/rules-engine'

export type Recharge = 'short' | 'long' | 'dawn' | 'manual'

const keys = {
  list: (campaignId: string) => ['characters', campaignId] as const,
  one: (characterId: string) => ['character', characterId] as const,
}

// Child tables are written through an untyped client: the same small helper
// serves five tables, and the rows are built from validated models.
export const db = supabase as unknown as SupabaseClient

export function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

/** Refetches a sheet and the party list it appears in, after any write to it. */
export function invalidateCharacter(queryClient: QueryClient, character: { id: string; campaignId: string }) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.one(character.id) }),
    queryClient.invalidateQueries({ queryKey: keys.list(character.campaignId) }),
  ])
}

// --- Party list ----------------------------------------------------------------

export function useCharacters(campaignId: string) {
  return useQuery({
    queryKey: keys.list(campaignId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('characters')
        .select('id, name, species, owner_id, hp_current, character_classes(class_slug, level, sort_order)')
        .eq('campaign_id', campaignId)
        .order('name')
      if (error) throw error
      return data.map((row) => ({
        ...row,
        classSummary: classSummary(
          [...row.character_classes]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((c) => ({ slug: c.class_slug, level: c.level })),
        ),
      }))
    },
  })
}

/** "Fighter 3 / Wizard 2", in the order given. */
export function classSummary(classes: { slug: string; level: number }[]): string {
  return classes.map((c) => `${className(c.slug)} ${c.level}`).join(' / ')
}

export function useCreateCharacter(campaignId: string) {
  const queryClient = useQueryClient()
  const user = useUser()
  return useMutation({
    mutationFn: async ({ name, classSlug, ruleset }: { name: string; classSlug: string; ruleset: string }) => {
      const { data, error } = await supabase
        .from('characters')
        .insert({
          campaign_id: campaignId,
          owner_id: user.id,
          name: name.trim(),
          ruleset: ruleset === '2014' ? '2014' : '2024',
          // A new character starts at full hit points: the level 1 maximum with no Constitution modifier yet.
          hp_current: classInfo(classSlug)?.hitDie ?? 1,
        })
        .select('id')
        .single()
      if (error) throw error
      if (classSlug) {
        check(await db.from('character_classes').insert({ character_id: data.id, class_slug: classSlug, level: 1 }))
      }
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.list(campaignId) }),
  })
}

// --- One character ---------------------------------------------------------------

export type ResourceModel = {
  id: string
  key: string
  label: string
  max: number | null
  used: number
  recharge: Recharge
}

export type ItemModel = ItemCustom & {
  id: string
  quantity: number
  equipped: boolean
  attuned: boolean
  notes: string
}

export type SpellModel = SpellCustom & {
  id: string
  classSlug: string
  prepared: boolean
  alwaysPrepared: boolean
}

export type ClassModel = {
  slug: string
  level: number
  subclass: string
  /** Null = the standard value for the class. */
  hitDie: HitDie | null
  casting: CastingType | null
  castingAbility: Ability | null
}

function oneOf<T>(allowed: readonly T[], value: unknown): T | null {
  return allowed.includes(value as T) ? (value as T) : null
}

export type OverrideModel = { id: string; target: string; op: 'add' | 'set'; value: number; label: string }

async function fetchCharacter(characterId: string) {
  const { data, error } = await supabase
    .from('characters')
    .select(
      '*, character_classes(*), character_choices(*), character_resources(*), character_items(*), character_overrides(*), character_spells(*)',
    )
    .eq('id', characterId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  const choice = (key: string) =>
    data.character_choices.find((c) => c.source === 'manual' && c.choice_key === key)?.value

  const classes: ClassModel[] = [...data.character_classes]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => ({
      slug: c.class_slug,
      level: c.level,
      subclass: c.subclass,
      hitDie: oneOf(HIT_DICE, c.hit_die),
      casting: oneOf(CASTING_TYPES, c.casting),
      castingAbility: oneOf(ABILITIES, c.casting_ability),
    }))

  const resources: ResourceModel[] = [...data.character_resources]
    .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label))
    .map((r) => ({ id: r.id, key: r.key, label: r.label, max: r.max, used: r.used, recharge: r.recharge as Recharge }))

  const items: ItemModel[] = [...data.character_items]
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .map((i) => ({
      ...itemCustomSchema.parse(i.custom ?? {}),
      id: i.id,
      quantity: i.quantity,
      equipped: i.equipped,
      attuned: i.attuned,
      notes: i.notes,
    }))

  const spells: SpellModel[] = data.character_spells
    .map((s) => ({ row: s, custom: spellCustomSchema.parse(s.custom ?? {}) }))
    .sort(
      (a, b) =>
        a.custom.level - b.custom.level ||
        a.row.sort_order - b.row.sort_order ||
        a.custom.name.localeCompare(b.custom.name),
    )
    .map(({ row, custom }) => ({
      ...custom,
      id: row.id,
      classSlug: row.class_slug,
      prepared: row.prepared,
      alwaysPrepared: row.always_prepared,
    }))

  const overrides: OverrideModel[] = data.character_overrides.map((o) => ({
    id: o.id,
    target: o.target,
    op: o.op === 'set' ? 'set' : 'add',
    value: Number(o.value),
    label: o.label,
  }))

  const skills = slugListSchema.parse(choice('skills') ?? [])
  const expertise = slugListSchema.parse(choice('expertise') ?? [])
  const extraSaves: Ability[] = abilityListSchema.parse(choice('save_proficiencies') ?? [])
  const otherProficiencies = typeof choice('other_proficiencies') === 'string' ? (choice('other_proficiencies') as string) : ''

  const input: CharacterInput = {
    ruleset: data.ruleset === '2014' ? '2014' : '2024',
    abilityScores: abilityScoresSchema.parse(data.ability_scores),
    speed: data.speed,
    classes,
    skillProficiencies: skills,
    expertise,
    extraSaveProficiencies: extraSaves,
    hpMaxOverride: data.hp_max_override,
    items,
    overrides,
  }

  return {
    id: data.id,
    campaignId: data.campaign_id,
    ownerId: data.owner_id,
    wikiPageId: data.wiki_page_id,
    name: data.name,
    species: data.species,
    background: data.background,
    xp: data.xp,
    hpCurrent: data.hp_current,
    hpTemp: data.hp_temp,
    conditions: data.conditions,
    exhaustion: data.exhaustion,
    inspiration: data.inspiration,
    deathSaves: deathSavesSchema.parse(data.death_saves),
    currency: currencySchema.parse(data.currency),
    hitDiceSpent: hitDiceSpentSchema.parse(data.hit_dice_spent),
    notes: notesSchema.parse(data.notes),
    classes,
    otherProficiencies,
    resources,
    items,
    spells,
    overrides,
    input,
    sheet: deriveSheet(input),
  }
}

export type CharacterModel = NonNullable<Awaited<ReturnType<typeof fetchCharacter>>>

export function useCharacter(characterId: string) {
  return useQuery({ queryKey: keys.one(characterId), queryFn: () => fetchCharacter(characterId) })
}

// Spell slots are stored as resources under reserved keys.
const SLOT_KEY = /^(spell_slot_\d|pact_slot)$/

export function slotKey(spellLevel: number): string {
  return `spell_slot_${spellLevel}`
}
export const PACT_KEY = 'pact_slot'

export function isSlotKey(key: string): boolean {
  return SLOT_KEY.test(key)
}

export function useDeleteCharacter(character: CharacterModel) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const rows = check(await db.from('characters').delete().eq('id', character.id).select('id'))
      if (!rows || rows.length === 0) throw new Error('You cannot delete this sheet.')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.list(character.campaignId) }),
  })
}
