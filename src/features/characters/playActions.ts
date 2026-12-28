import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Currency, Feature } from '@/rules-engine'
import { check, db, invalidateCharacter, PACT_KEY, type CharacterModel, type Recharge } from './api'

type CharacterPatch = {
  hp_current?: number
  hp_temp?: number
  conditions?: string[]
  exhaustion?: number
  inspiration?: boolean
  death_saves?: { successes: number; failures: number }
  currency?: Currency
  hit_dice_spent?: Record<string, number>
  notes?: { features: Feature[]; text: string }
}

export type CharacterActions = ReturnType<typeof useCharacterActions>

/**
 * Everything that changes a sheet during play. Each action is one small write;
 * the sheet is refetched afterwards so derived numbers are always recomputed.
 */
export function useCharacterActions(character: CharacterModel) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSettled: () => invalidateCharacter(queryClient, character),
  })

  const patch = async (values: CharacterPatch) => {
    const rows = check(await db.from('characters').update(values).eq('id', character.id).select('id'))
    if (!rows || rows.length === 0) throw new Error('You cannot change this sheet.')
  }

  /** Sets `used` for a resource, creating the row for spell slots on first use. */
  const setUsed = async (key: string, used: number, recharge: Recharge = 'long') => {
    const rows = check(
      await db.from('character_resources').update({ used }).eq('character_id', character.id).eq('key', key).select('id'),
    )
    if (!rows || rows.length === 0) {
      check(await db.from('character_resources').insert({ character_id: character.id, key, used, recharge }))
    }
  }

  const { sheet } = character

  return {
    pending: mutation.isPending,
    error: mutation.error,

    damage: (amount: number) =>
      mutation.mutate(async () => {
        const fromTemp = Math.min(character.hpTemp, amount)
        await patch({
          hp_temp: character.hpTemp - fromTemp,
          hp_current: Math.max(0, character.hpCurrent - (amount - fromTemp)),
        })
      }),

    heal: (amount: number) =>
      mutation.mutate(() =>
        patch({
          hp_current: Math.min(sheet.hpMax, character.hpCurrent + amount),
          // Regaining any hit points ends dying.
          death_saves: { successes: 0, failures: 0 },
        }),
      ),

    /** Temporary hit points do not stack: keep the higher value. */
    setTemp: (amount: number) => mutation.mutate(() => patch({ hp_temp: Math.max(character.hpTemp, amount) })),

    patch: (values: CharacterPatch) => mutation.mutate(() => patch(values)),

    setUsed: (key: string, used: number, recharge?: Recharge) =>
      mutation.mutate(() => setUsed(key, Math.max(0, used), recharge)),

    spendHitDie: (die: string) =>
      mutation.mutate(() =>
        patch({ hit_dice_spent: { ...character.hitDiceSpent, [die]: (character.hitDiceSpent[die] ?? 0) + 1 } }),
      ),

    setSpellPrepared: (spellId: string, prepared: boolean) =>
      mutation.mutate(async () => {
        check(await db.from('character_spells').update({ prepared }).eq('id', spellId))
      }),

    setItem: (itemId: string, values: { equipped?: boolean; attuned?: boolean; quantity?: number }) =>
      mutation.mutate(async () => {
        check(await db.from('character_items').update(values).eq('id', itemId))
      }),

    /** Picks up plain gear during play. Weapons and armour need the build editor for their numbers. */
    addItem: (item: { name: string; quantity: number; weight: number }) =>
      mutation.mutate(async () => {
        check(
          await db.from('character_items').insert({
            character_id: character.id,
            custom: { name: item.name.trim(), weight: item.weight },
            quantity: item.quantity,
            sort_order: character.items.length,
          }),
        )
      }),

    removeItem: (itemId: string) =>
      mutation.mutate(async () => {
        check(await db.from('character_items').delete().eq('id', itemId))
      }),

    /** The free notes only; the feature list is part of the build. */
    setNotes: (text: string) => mutation.mutate(() => patch({ notes: { features: character.notes.features, text } })),

    shortRest: () =>
      mutation.mutate(async () => {
        check(
          await db
            .from('character_resources')
            .update({ used: 0 })
            .eq('character_id', character.id)
            .or(`recharge.eq.short,key.eq.${PACT_KEY}`),
        )
      }),

    longRest: () =>
      mutation.mutate(async () => {
        check(
          await db
            .from('character_resources')
            .update({ used: 0 })
            .eq('character_id', character.id)
            .in('recharge', ['short', 'long']),
        )
        // 2024: all hit dice return. 2014: half of the total (minimum one).
        const spent: Record<string, number> = {}
        if (character.input.ruleset === '2014') {
          let toRegain = Math.max(1, Math.floor(sheet.level / 2))
          for (const { die } of sheet.hitDice) {
            const stillSpent = Math.max(0, (character.hitDiceSpent[die] ?? 0) - toRegain)
            toRegain -= (character.hitDiceSpent[die] ?? 0) - stillSpent
            if (stillSpent > 0) spent[die] = stillSpent
          }
        }
        await patch({
          hp_current: sheet.hpMax,
          hp_temp: 0,
          hit_dice_spent: spent,
          death_saves: { successes: 0, failures: 0 },
          exhaustion: Math.max(0, character.exhaustion - 1),
        })
      }),
  }
}
