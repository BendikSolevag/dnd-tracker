import { useMutation, useQueryClient } from '@tanstack/react-query'
import { className, deriveSheet, type Ability, type Feature, type ItemCustom, type SpellCustom } from '@/rules-engine'
import { check, db, invalidateCharacter, isSlotKey, type CharacterModel, type ClassModel, type Recharge } from './api'

/** The build as the editor holds it. Rows without an `id` are new. */
export type BuildDraft = {
  name: string
  species: string
  background: string
  ruleset: '2014' | '2024'
  /** The player the sheet belongs to. Only the DM changes it. */
  ownerId: string | null
  speed: number
  hpMaxOverride: number | null
  wikiPageId: string | null
  abilityScores: Record<Ability, number>
  classes: ClassModel[]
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

function resourceKey(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'resource'
  let key = base
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`
  taken.add(key)
  return key
}

/** The rows the draft keeps, and the ids of existing rows it dropped. */
function removedIds(existing: { id: string }[], kept: { id?: string }[]): string[] {
  const keptIds = new Set(kept.map((row) => row.id))
  return existing.filter((row) => !keptIds.has(row.id)).map((row) => row.id)
}

/** A class may be listed once: the database keys class rows on (character, class). */
export function duplicateClass(classes: { slug: string }[]): string | null {
  const seen = new Set<string>()
  for (const { slug } of classes) {
    if (!slug) continue
    if (seen.has(slug)) return className(slug)
    seen.add(slug)
  }
  return null
}

/**
 * Current hit points after the build changes the maximum: a character at full
 * health stays at full health, and nobody ends up above the new maximum.
 */
function hitPointsAfter(character: CharacterModel, draft: BuildDraft): number {
  const newMax = deriveSheet({
    ruleset: draft.ruleset,
    abilityScores: draft.abilityScores,
    speed: draft.speed,
    classes: draft.classes.filter((c) => c.slug),
    skillProficiencies: draft.skills,
    expertise: draft.expertise,
    extraSaveProficiencies: draft.extraSaves,
    hpMaxOverride: draft.hpMaxOverride,
    items: draft.items,
    overrides: draft.overrides,
  }).hpMax
  const wasFull = character.hpCurrent >= character.sheet.hpMax
  return wasFull ? newMax : Math.min(character.hpCurrent, newMax)
}

/** The payload for `save_character_build` (see the migration for its shape). */
function buildPayload(character: CharacterModel, draft: BuildDraft) {
  const manualResources = character.resources.filter((r) => !isSlotKey(r.key))
  const takenKeys = new Set(character.resources.map((r) => r.key))

  const resources = draft.resources.filter((r) => r.label.trim())
  const items = draft.items.filter((i) => i.name.trim())
  const spells = draft.spells.filter((s) => s.name.trim())
  const overrides = draft.overrides.filter((o) => o.target)

  return {
    name: draft.name.trim(),
    species: draft.species.trim(),
    background: draft.background.trim(),
    ruleset: draft.ruleset,
    speed: draft.speed,
    hp_max_override: draft.hpMaxOverride,
    hp_current: hitPointsAfter(character, draft),
    wiki_page_id: draft.wikiPageId,
    ability_scores: draft.abilityScores,
    notes: { features: draft.features.filter((f) => f.name.trim()), text: draft.notesText },
    // Sent only when it changes, so a player's save never touches ownership.
    ...(draft.ownerId !== character.ownerId ? { owner_id: draft.ownerId } : {}),
    classes: draft.classes
      .filter((c) => c.slug)
      .map((c) => ({
        slug: c.slug,
        level: c.level,
        subclass: c.subclass.trim(),
        hit_die: c.hitDie,
        casting: c.casting,
        casting_ability: c.castingAbility,
      })),
    choices: {
      skills: draft.skills,
      expertise: draft.expertise,
      save_proficiencies: draft.extraSaves,
      other_proficiencies: draft.otherProficiencies,
    },
    // Resources keep their `used` count; spell slot rows are not part of the draft.
    resources: resources.map((r) => ({
      id: r.id,
      label: r.label.trim(),
      max: r.max,
      recharge: r.recharge,
      ...(r.id ? {} : { key: resourceKey(r.label, takenKeys) }),
    })),
    items: items.map(({ id, quantity, equipped, attuned, notes, ...custom }) => ({
      id,
      custom: { ...custom, name: custom.name.trim() },
      quantity,
      equipped,
      attuned,
      notes,
    })),
    spells: spells.map(({ id, classSlug, prepared, alwaysPrepared, ...custom }) => ({
      id,
      custom: { ...custom, name: custom.name.trim() },
      class_slug: classSlug,
      // A cantrip is always available; "prepared" only means something for levelled spells.
      prepared: custom.level > 0 && prepared,
      always_prepared: alwaysPrepared,
    })),
    overrides: overrides.map(({ id, target, op, value, label }) => ({ id, target, op, value, label })),
    removed: {
      resources: removedIds(manualResources, resources),
      items: removedIds(character.items, items),
      spells: removedIds(character.spells, spells),
      overrides: removedIds(character.overrides, overrides),
    },
  }
}

/** Writes a whole build in one database transaction: it is saved completely or not at all. */
export function useSaveBuild(character: CharacterModel) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (draft: BuildDraft) => {
      const twice = duplicateClass(draft.classes)
      if (twice) throw new Error(`${twice} is listed twice. Put all its levels on one row.`)
      check(
        await db.rpc('save_character_build', {
          p_character_id: character.id,
          p_build: buildPayload(character, draft),
        }),
      )
    },
    onSettled: () => invalidateCharacter(queryClient, character),
  })
}
