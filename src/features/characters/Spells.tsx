import { ABILITY_NAMES, classInfo, formatModifier, type SpellCustom } from '@/rules-engine'
import { PACT_KEY, slotKey, type CharacterModel, type SpellModel } from './api'
import { RemoveButton } from './editorParts'
import type { CharacterActions } from './playActions'
import type { BuildDraft } from './saveBuild'
import { Pips, Section } from './sheetParts'

type SpellDraft = BuildDraft['spells'][number]

const LEVEL_NAMES = ['Cantrips', '1st level', '2nd level', '3rd level', '4th level', '5th level', '6th level', '7th level', '8th level', '9th level']

function className(slug: string): string {
  return classInfo(slug)?.name ?? slug
}

function meta(spell: SpellCustom): string {
  return [
    spell.castingTime,
    spell.range,
    spell.components,
    spell.duration,
    spell.concentration ? 'Concentration' : '',
    spell.ritual ? 'Ritual' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

// --- Play view -------------------------------------------------------------------

/** Spellcasting numbers, slots and the spell list. Hidden for characters with neither slots nor spells. */
export function SpellsSection({ character, actions, locked }: { character: CharacterModel; actions: CharacterActions; locked: boolean }) {
  const { sheet, spells } = character
  const used = (key: string) => character.resources.find((r) => r.key === key)?.used ?? 0
  const slots = sheet.spellSlots.map((max, index) => ({ max, level: index + 1 })).filter((s) => s.max > 0)

  if (spells.length === 0 && slots.length === 0 && !sheet.pactSlots && sheet.spellcasting.length === 0) return null

  const levels = [...new Set(spells.map((s) => s.level))].sort((a, b) => a - b)
  const preparedCount = spells.filter((s) => s.level > 0 && s.prepared && !s.alwaysPrepared).length

  return (
    <Section
      title="Spells"
      aside={preparedCount > 0 ? <span className="text-xs text-muted">{preparedCount} prepared</span> : undefined}
    >
      {sheet.spellcasting.length > 0 && (
        <ul className="mb-4 grid gap-1 text-sm">
          {sheet.spellcasting.map((casting) => (
            <li key={casting.classSlug}>
              <span className="font-medium">{casting.className}</span>{' '}
              <span className="text-muted">({ABILITY_NAMES[casting.ability]})</span>: save DC{' '}
              <span className="font-semibold">{casting.saveDc}</span>, spell attack{' '}
              <span className="font-semibold">{formatModifier(casting.attackBonus)}</span>
            </li>
          ))}
        </ul>
      )}

      {(slots.length > 0 || sheet.pactSlots) && (
        <ul className="mb-4 grid gap-3">
          {slots.map((slot) => (
            <li key={slot.level} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">Level {slot.level} slots</span>
              <Pips
                label={`level ${slot.level} spell slot`}
                max={slot.max}
                used={used(slotKey(slot.level))}
                disabled={locked}
                onChange={(next) => actions.setUsed(slotKey(slot.level), next, 'long')}
              />
            </li>
          ))}
          {sheet.pactSlots && (
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                Pact slots <span className="text-xs text-muted">· level {sheet.pactSlots.slotLevel} · short rest</span>
              </span>
              <Pips
                label="pact slot"
                max={sheet.pactSlots.slots}
                used={used(PACT_KEY)}
                disabled={locked}
                onChange={(next) => actions.setUsed(PACT_KEY, next, 'short')}
              />
            </li>
          )}
        </ul>
      )}

      {spells.length === 0 ? (
        <p className="text-sm text-muted">No spells listed yet. Add them under “Edit build”.</p>
      ) : (
        <div className="grid gap-4">
          {levels.map((level) => (
            <div key={level}>
              <h4 className="mb-1 font-sans text-xs font-semibold uppercase tracking-wide text-muted">{LEVEL_NAMES[level]}</h4>
              <ul className="divide-y divide-border">
                {spells
                  .filter((s) => s.level === level)
                  .map((spell) => (
                    <SpellRow key={spell.id} spell={spell} locked={locked} onPrepare={(next) => actions.setSpellPrepared(spell.id, next)} />
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

function SpellRow({ spell, locked, onPrepare }: { spell: SpellModel; locked: boolean; onPrepare: (prepared: boolean) => void }) {
  const details = meta(spell)
  const ready = spell.level === 0 || spell.alwaysPrepared || spell.prepared
  return (
    <li className="flex items-start gap-3 py-2">
      {spell.level > 0 &&
        (spell.alwaysPrepared ? (
          <span className="mt-0.5 w-5 text-center text-sm" title="Always prepared" aria-label="Always prepared">
            ★
          </span>
        ) : (
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0"
            aria-label={`${spell.name} prepared`}
            title="Prepared"
            checked={spell.prepared}
            disabled={locked}
            onChange={(e) => onPrepare(e.target.checked)}
          />
        ))}
      <details className="min-w-0 flex-1">
        <summary className={`cursor-pointer ${ready ? 'font-medium' : 'text-muted'}`}>
          {spell.name}
          {spell.school && <span className="ml-2 text-xs font-normal text-muted">{spell.school}</span>}
          {spell.concentration && <span className="ml-2 text-xs font-normal text-muted">C</span>}
          {spell.ritual && <span className="ml-1 text-xs font-normal text-muted">R</span>}
        </summary>
        <div className="mt-1 grid gap-1 text-sm">
          {details && <p className="text-muted">{details}</p>}
          {spell.classSlug && <p className="text-xs text-muted">Cast as {className(spell.classSlug)}</p>}
          {spell.description ? <p className="whitespace-pre-wrap">{spell.description}</p> : !details && <p className="text-muted">No details entered.</p>}
        </div>
      </details>
    </li>
  )
}

// --- Build editor ----------------------------------------------------------------

export function emptySpell(classSlug: string): SpellDraft {
  return {
    name: '',
    level: 0,
    school: '',
    castingTime: '1 action',
    range: '',
    components: '',
    duration: '',
    concentration: false,
    ritual: false,
    description: '',
    classSlug,
    prepared: false,
    alwaysPrepared: false,
  }
}

export function SpellsEditor({
  spells,
  classes,
  onChange,
  onRemove,
  onAdd,
}: {
  spells: SpellDraft[]
  classes: { slug: string }[]
  onChange: (index: number, patch: Partial<SpellDraft>) => void
  onRemove: (index: number) => void
  onAdd: (spell: SpellDraft) => void
}) {
  const casters = classes.filter((c) => (classInfo(c.slug)?.casting ?? 'none') !== 'none')
  return (
    <div className="grid gap-3">
      {spells.map((spell, index) => {
        const n = index + 1
        return (
          <div key={spell.id ?? `new-${index}`} className="grid gap-2 rounded border border-border p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_10rem_auto]">
              <input
                className="input col-span-2 sm:col-span-1"
                aria-label={`Spell ${n} name`}
                placeholder="Spell name"
                value={spell.name}
                onChange={(e) => onChange(index, { name: e.target.value })}
              />
              <select
                className="input"
                aria-label={`Spell ${n} level`}
                value={spell.level}
                onChange={(e) => onChange(index, { level: Number(e.target.value) })}
              >
                {LEVEL_NAMES.map((label, level) => (
                  <option key={level} value={level}>
                    {level === 0 ? 'Cantrip' : label}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label={`Spell ${n} class`}
                value={spell.classSlug}
                onChange={(e) => onChange(index, { classSlug: e.target.value })}
              >
                <option value="">No class</option>
                {casters.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {className(c.slug)}
                  </option>
                ))}
                {spell.classSlug && !casters.some((c) => c.slug === spell.classSlug) && (
                  <option value={spell.classSlug}>{className(spell.classSlug)}</option>
                )}
              </select>
              <RemoveButton label={`Remove spell ${n}`} onClick={() => onRemove(index)} />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <input className="input" aria-label={`Spell ${n} school`} placeholder="School" value={spell.school} onChange={(e) => onChange(index, { school: e.target.value })} />
              <input className="input" aria-label={`Spell ${n} casting time`} placeholder="Casting time" value={spell.castingTime} onChange={(e) => onChange(index, { castingTime: e.target.value })} />
              <input className="input" aria-label={`Spell ${n} range`} placeholder="Range" value={spell.range} onChange={(e) => onChange(index, { range: e.target.value })} />
              <input className="input" aria-label={`Spell ${n} components`} placeholder="Components, e.g. V, S, M" value={spell.components} onChange={(e) => onChange(index, { components: e.target.value })} />
              <input className="input" aria-label={`Spell ${n} duration`} placeholder="Duration" value={spell.duration} onChange={(e) => onChange(index, { duration: e.target.value })} />
            </div>
            <textarea
              className="input min-h-20"
              aria-label={`Spell ${n} description`}
              placeholder="What the spell does"
              value={spell.description}
              onChange={(e) => onChange(index, { description: e.target.value })}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={spell.concentration} onChange={(e) => onChange(index, { concentration: e.target.checked })} />
                Concentration
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={spell.ritual} onChange={(e) => onChange(index, { ritual: e.target.checked })} />
                Ritual
              </label>
              {spell.level > 0 && (
                <>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={spell.prepared} onChange={(e) => onChange(index, { prepared: e.target.checked })} />
                    Prepared
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={spell.alwaysPrepared} onChange={(e) => onChange(index, { alwaysPrepared: e.target.checked })} />
                    Always prepared
                  </label>
                </>
              )}
            </div>
          </div>
        )
      })}
      <div>
        <button type="button" className="btn" onClick={() => onAdd(emptySpell(casters[0]?.slug ?? ''))}>
          Add spell
        </button>
      </div>
    </div>
  )
}
