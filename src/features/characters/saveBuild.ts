import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Ability, Feature, ItemCustom, SpellCustom } from '@/rules-engine'
import { check, db, invalidateCharacter, isSlotKey, type CharacterModel, type Recharge } from './api'

/** The build as the editor holds it. Rows without an `id` are new. */
export type BuildDraft = {
  name: string
  species: string
  background: string
  speed: number
  hpMaxOverride: number | null
  wikiPageId: string | null
  abilityScores: Record<Ability, number>
  classes: { slug: string; level: number; subclass: string }[]
  skills: string[]
  expertise: string[]
  extraSaves: Ability[]
  otherProficiencies: string
  resources: { id?: string; label: string; max: number | null; recharge: Recharge }[]
  items: (ItemCustom & { id?: string; quantity: number; equipped: boolean; attuned: boolean; notes: string })[]
  overrides: { id?: string; target: string; op: 'add' | 'set'; value: number; label: string }[]
  spells: (SpellCustom & { id?: string; classSlug: string; prepared: boolean; alwaysPrepared: boolean })[]
  features: Feature[]
  notesText: string
}

type DraftRow = { id?: string; values: Record<string, unknown> }

/** Deletes rows that left the draft, updates those that stayed, inserts new ones. */
async function syncRows(
  table: 'character_resources' | 'character_items' | 'character_overrides' | 'character_spells',
  characterId: string,
  existingIds: string[],
  rows: DraftRow[],
) {
  const kept = new Set(rows.flatMap((r) => (r.id ? [r.id] : [])))
  const removed = existingIds.filter((id) => !kept.has(id))
  if (removed.length > 0) check(await db.from(table).delete().in('id', removed))
  for (const row of rows) {
    if (row.id) check(await db.from(table).update(row.values).eq('id', row.id))
  }
  const fresh = rows.filter((r) => !r.id).map((r) => ({ ...r.values, character_id: characterId }))
  if (fresh.length > 0) check(await db.from(table).insert(fresh))
}

function resourceKey(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'resource'
  let key = base
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`
  taken.add(key)
  return key
}

async function saveCharacterRow(id: string, draft: BuildDraft) {
  const rows = check(
    await db
      .from('characters')
      .update({
        name: draft.name.trim(),
        species: draft.species.trim(),
        background: draft.background.trim(),
        speed: draft.speed,
        hp_max_override: draft.hpMaxOverride,
        wiki_page_id: draft.wikiPageId,
        ability_scores: draft.abilityScores,
        notes: { features: draft.features.filter((f) => f.name.trim()), text: draft.notesText },
      })
      .eq('id', id)
      .select('id'),
  )
  if (!rows || rows.length === 0) throw new Error('You cannot change this sheet.')
}

// Classes and manual choices are small and carry no play state: replace them.
async function replaceClasses(id: string, draft: BuildDraft) {
  check(await db.from('character_classes').delete().eq('character_id', id))
  const classes = draft.classes.filter((c) => c.slug)
  if (classes.length === 0) return
  check(
    await db.from('character_classes').insert(
      classes.map((c, index) => ({
        character_id: id,
        class_slug: c.slug,
        level: c.level,
        subclass: c.subclass.trim(),
        sort_order: index,
      })),
    ),
  )
}

async function replaceChoices(id: string, draft: BuildDraft) {
  check(await db.from('character_choices').delete().eq('character_id', id).eq('source', 'manual'))
  check(
    await db.from('character_choices').insert(
      [
        { choice_key: 'skills', value: draft.skills },
        { choice_key: 'expertise', value: draft.expertise },
        { choice_key: 'save_proficiencies', value: draft.extraSaves },
        { choice_key: 'other_proficiencies', value: draft.otherProficiencies },
      ].map((c) => ({ ...c, character_id: id, source: 'manual' })),
    ),
  )
}

/** Resources keep their `used` count; spell slot rows are not part of the draft. */
function resourceRows(character: CharacterModel, draft: BuildDraft): DraftRow[] {
  const takenKeys = new Set(character.resources.map((r) => r.key))
  return draft.resources
    .filter((r) => r.label.trim())
    .map((r, index) => ({
      id: r.id,
      values: {
        label: r.label.trim(),
        max: r.max,
        recharge: r.recharge,
        sort_order: index,
        ...(r.id ? {} : { key: resourceKey(r.label, takenKeys) }),
      },
    }))
}

function itemRows(draft: BuildDraft): DraftRow[] {
  return draft.items
    .filter((i) => i.name.trim())
    .map((item, index) => {
      const { id, quantity, equipped, attuned, notes, ...custom } = item
      return {
        id,
        values: { custom: { ...custom, name: custom.name.trim() }, quantity, equipped, attuned, notes, sort_order: index },
      }
    })
}

function spellRows(draft: BuildDraft): DraftRow[] {
  return draft.spells
    .filter((s) => s.name.trim())
    .map((spell, index) => {
      const { id, classSlug, prepared, alwaysPrepared, ...custom } = spell
      return {
        id,
        values: {
          custom: { ...custom, name: custom.name.trim() },
          class_slug: classSlug,
          // A cantrip is always available; "prepared" only means something for levelled spells.
          prepared: custom.level > 0 && prepared,
          always_prepared: alwaysPrepared,
          sort_order: index,
        },
      }
    })
}

function overrideRows(draft: BuildDraft): DraftRow[] {
  return draft.overrides.filter((o) => o.target).map(({ id, ...values }) => ({ id, values }))
}

/** Writes a whole build: the character row first, then each child table in turn. */
export function useSaveBuild(character: CharacterModel) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (draft: BuildDraft) => {
      const { id } = character
      const ids = (rows: { id: string }[]) => rows.map((row) => row.id)
      const manualResources = character.resources.filter((r) => !isSlotKey(r.key))

      await saveCharacterRow(id, draft)
      await replaceClasses(id, draft)
      await replaceChoices(id, draft)
      await syncRows('character_resources', id, ids(manualResources), resourceRows(character, draft))
      await syncRows('character_items', id, ids(character.items), itemRows(draft))
      await syncRows('character_spells', id, ids(character.spells), spellRows(draft))
      await syncRows('character_overrides', id, ids(character.overrides), overrideRows(draft))
    },
    onSettled: () => invalidateCharacter(queryClient, character),
  })
}
