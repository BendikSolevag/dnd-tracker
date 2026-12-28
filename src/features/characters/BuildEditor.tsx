import { useState, type FormEvent, type ReactNode } from 'react'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaignContext } from '@/features/campaigns/CampaignLayout'
import { useWikiPages } from '@/features/wiki/api'
import { slugify } from '@/lib/slug'
import {
  ABILITIES,
  ABILITY_NAMES,
  CLASSES,
  HIT_DICE,
  SKILLS,
  classInfo,
  className,
  resolveClass,
  type Ability,
  type CastingType,
  type HitDie,
} from '@/rules-engine'
import { isSlotKey, type CharacterModel, type Recharge } from './api'
import { clampInt, RemoveButton, toInt } from './editorParts'
import { ItemRow } from './ItemRow'
import { duplicateClass, useSaveBuild, type BuildDraft } from './saveBuild'
import { SpellsEditor } from './Spells'

/** The draft fields that are lists of rows the editor adds to, edits and removes from. */
type ListField = 'classes' | 'resources' | 'items' | 'overrides' | 'features' | 'spells'

const OVERRIDE_TARGETS: { value: string; label: string }[] = [
  { value: 'ac', label: 'Armour class' },
  { value: 'initiative', label: 'Initiative' },
  { value: 'speed', label: 'Speed' },
  { value: 'hp_max', label: 'Hit point maximum' },
  { value: 'attack', label: 'All attack rolls' },
  { value: 'damage', label: 'All damage rolls' },
  { value: 'spell_dc', label: 'Spell save DC' },
  { value: 'spell_attack', label: 'Spell attack' },
  { value: 'passive:perception', label: 'Passive Perception' },
  ...ABILITIES.map((a) => ({ value: `save:${a}`, label: `${ABILITY_NAMES[a]} save` })),
  ...ABILITIES.map((a) => ({ value: `ability:${a}`, label: `${ABILITY_NAMES[a]} score` })),
  ...SKILLS.map((s) => ({ value: `skill:${s.slug}`, label: `Skill: ${s.name}` })),
]

const CASTING_LABELS: Record<CastingType, string> = {
  none: 'no spellcasting',
  full: 'full caster',
  half: 'half caster',
  third: 'third caster',
  pact: 'pact magic',
}

function toDraft(character: CharacterModel): BuildDraft {
  return {
    name: character.name,
    species: character.species,
    background: character.background,
    ruleset: character.input.ruleset,
    ownerId: character.ownerId,
    speed: character.input.speed,
    hpMaxOverride: character.input.hpMaxOverride,
    wikiPageId: character.wikiPageId,
    abilityScores: { ...character.input.abilityScores },
    classes: character.classes.map((c) => ({ ...c })),
    skills: [...character.input.skillProficiencies],
    expertise: [...character.input.expertise],
    extraSaves: [...character.input.extraSaveProficiencies],
    otherProficiencies: character.otherProficiencies,
    resources: character.resources
      .filter((r) => !isSlotKey(r.key))
      .map((r) => ({ id: r.id, label: r.label, max: r.max, recharge: r.recharge })),
    items: character.items.map((i) => ({ ...i })),
    overrides: character.overrides.map((o) => ({ ...o })),
    spells: character.spells.map((s) => ({ ...s })),
    features: character.notes.features.map((f) => ({ ...f })),
    notesText: character.notes.text,
  }
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="card p-4">
      <legend className="px-1 font-display text-lg font-semibold">{title}</legend>
      {hint && <p className="mb-3 text-sm text-muted">{hint}</p>}
      {children}
    </fieldset>
  )
}

/** Manual build: every choice is entered by hand; the sheet computes the rest. */
export function BuildEditor({ character, onDone }: { character: CharacterModel; onDone: () => void }) {
  const { campaign, isDm } = useCampaignContext()
  const { data: pages } = useWikiPages(campaign.id)
  const save = useSaveBuild(character)
  const [draft, setDraft] = useState<BuildDraft>(() => toDraft(character))

  const set = <K extends keyof BuildDraft>(key: K, value: BuildDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  /** Replaces one row of a list field. */
  const setRow = <K extends ListField>(key: K, index: number, patch: Partial<BuildDraft[K][number]>) =>
    setDraft((d) => ({
      ...d,
      [key]: (d[key] as object[]).map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }))
  const removeRow = (key: ListField, index: number) =>
    setDraft((d) => ({ ...d, [key]: (d[key] as object[]).filter((_, i) => i !== index) }))

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (draft.name.trim()) save.mutate(draft, { onSuccess: onDone })
  }

  function toggleSkill(slug: string, field: 'skills' | 'expertise') {
    setDraft((d) => {
      const has = d[field].includes(slug)
      const next = has ? d[field].filter((s) => s !== slug) : [...d[field], slug]
      // Expertise implies proficiency.
      if (field === 'expertise' && !has && !d.skills.includes(slug)) return { ...d, expertise: next, skills: [...d.skills, slug] }
      if (field === 'skills' && has) return { ...d, skills: next, expertise: d.expertise.filter((s) => s !== slug) }
      return { ...d, [field]: next }
    })
  }

  const startingSaves: readonly Ability[] = classInfo(draft.classes[0]?.slug ?? '')?.saves ?? []
  const characterPages = (pages ?? []).filter((p) => p.type === 'character' || p.id === draft.wikiPageId)
  const repeatedClass = duplicateClass(draft.classes)
  const startingClassIsCustom = Boolean(draft.classes[0]?.slug) && !classInfo(draft.classes[0]!.slug)

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <h2 className="text-3xl font-semibold">Edit build</h2>

      <Group title="Identity">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="b-name" className="label">
              Name
            </label>
            <input id="b-name" className="input" value={draft.name} maxLength={120} required onChange={(e) => set('name', e.target.value)} />
          </div>
          <div>
            <label htmlFor="b-species" className="label">
              Species
            </label>
            <input id="b-species" className="input" value={draft.species} maxLength={80} onChange={(e) => set('species', e.target.value)} />
          </div>
          <div>
            <label htmlFor="b-background" className="label">
              Background
            </label>
            <input id="b-background" className="input" value={draft.background} maxLength={80} onChange={(e) => set('background', e.target.value)} />
          </div>
          <div>
            <label htmlFor="b-speed" className="label">
              Speed (ft)
            </label>
            <input
              id="b-speed"
              className="input"
              inputMode="numeric"
              value={draft.speed}
              onChange={(e) => set('speed', clampInt(e.target.value, 0, 300))}
            />
          </div>
          <div>
            <label htmlFor="b-hp" className="label">
              Hit point maximum <span className="font-normal text-muted">(blank = calculated)</span>
            </label>
            <input
              id="b-hp"
              className="input"
              inputMode="numeric"
              placeholder={`Calculated: ${character.sheet.hpMax}`}
              value={draft.hpMaxOverride ?? ''}
              onChange={(e) => set('hpMaxOverride', e.target.value.trim() ? Math.max(1, toInt(e.target.value, 1)) : null)}
            />
          </div>
          <div>
            <label htmlFor="b-wiki" className="label">
              Wiki page
            </label>
            <select id="b-wiki" className="input" value={draft.wikiPageId ?? ''} onChange={(e) => set('wikiPageId', e.target.value || null)}>
              <option value="">None</option>
              {characterPages.map((page) => (
                <option key={page.id} value={page.id}>
                  {page.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="b-ruleset" className="label">
              Rules
            </label>
            <select
              id="b-ruleset"
              className="input"
              value={draft.ruleset}
              onChange={(e) => set('ruleset', e.target.value === '2014' ? '2014' : '2024')}
            >
              <option value="2024">2024 rules</option>
              <option value="2014">2014 rules</option>
            </select>
          </div>
          {isDm && (
            <div>
              <label htmlFor="b-owner" className="label">
                Player <span className="font-normal text-muted">(who can edit this sheet)</span>
              </label>
              <select id="b-owner" className="input" value={draft.ownerId ?? ''} onChange={(e) => set('ownerId', e.target.value || null)}>
                <option value="">No player (DM only)</option>
                {campaign.campaign_members.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {member.profiles.display_name}
                    {member.role === 'dm' ? ' (DM)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Group>

      <Group
        title="Classes"
        hint="The first class is the starting class: it sets saving throws and the level 1 hit points. For a class that is not in the list, type its name and set its hit die and spellcasting. A subclass that casts spells (Eldritch Knight, Arcane Trickster) is a third caster."
      >
        <div className="grid gap-3">
          {draft.classes.map((row, index) => {
            const standard = classInfo(row.slug)
            const resolved = resolveClass(row)
            return (
            <div key={`${index}-${draft.classes.length}`} className="grid gap-2">
            <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-2 sm:grid-cols-[minmax(0,12rem)_5rem_minmax(0,1fr)_auto]">
              <input
                className="input"
                aria-label={`Class ${index + 1}`}
                list="class-options"
                placeholder="Class"
                defaultValue={className(row.slug)}
                onBlur={(e) => {
                  const typed = e.target.value.trim()
                  const known = CLASSES.find((c) => c.name.toLowerCase() === typed.toLowerCase())
                  setRow('classes', index, { slug: known?.slug ?? (typed ? slugify(typed, 40) : '') })
                }}
              />
              <input
                className="input"
                aria-label={`Class ${index + 1} level`}
                inputMode="numeric"
                value={row.level}
                onChange={(e) => setRow('classes', index, { level: clampInt(e.target.value, 1, 20) })}
              />
              <input
                className="input col-span-2 sm:col-span-1"
                aria-label={`Class ${index + 1} subclass`}
                placeholder="Subclass (optional)"
                value={row.subclass}
                maxLength={80}
                onChange={(e) => setRow('classes', index, { subclass: e.target.value })}
              />
              <RemoveButton label={`Remove class ${index + 1}`} onClick={() => removeRow('classes', index)} />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                className="input"
                aria-label={`Class ${index + 1} hit die`}
                value={row.hitDie ?? ''}
                onChange={(e) => setRow('classes', index, { hitDie: e.target.value ? (Number(e.target.value) as HitDie) : null })}
              >
                <option value="">{standard ? `Hit die: standard (d${standard.hitDie})` : 'Hit die: not set'}</option>
                {HIT_DICE.map((die) => (
                  <option key={die} value={die}>
                    Hit die: d{die}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label={`Class ${index + 1} spellcasting`}
                value={row.casting ?? ''}
                onChange={(e) => setRow('classes', index, { casting: (e.target.value || null) as CastingType | null })}
              >
                <option value="">
                  {standard ? `Spells: standard (${CASTING_LABELS[standard.casting]})` : 'Spells: no spellcasting'}
                </option>
                {(Object.keys(CASTING_LABELS) as CastingType[]).map((casting) => (
                  <option key={casting} value={casting}>
                    Spells: {CASTING_LABELS[casting]}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label={`Class ${index + 1} spellcasting ability`}
                value={row.castingAbility ?? ''}
                disabled={resolved.casting === 'none'}
                onChange={(e) => setRow('classes', index, { castingAbility: (e.target.value || null) as Ability | null })}
              >
                <option value="">
                  {standard?.castingAbility
                    ? `Casts with: standard (${ABILITY_NAMES[standard.castingAbility]})`
                    : 'Casts with: not set'}
                </option>
                {ABILITIES.map((ability) => (
                  <option key={ability} value={ability}>
                    Casts with: {ABILITY_NAMES[ability]}
                  </option>
                ))}
              </select>
            </div>
            {row.slug && resolved.hitDie === null && (
              <p className="text-sm text-muted">
                Pick a hit die for {resolved.name}, or its levels add no hit points and no hit dice.
              </p>
            )}
            {resolved.casting !== 'none' && !resolved.castingAbility && (
              <p className="text-sm text-muted">Pick the ability {resolved.name} casts with to get a spell save DC.</p>
            )}
            </div>
            )
          })}
          {repeatedClass && (
            <p className="text-sm text-danger">{repeatedClass} is listed twice. Put all its levels on one row.</p>
          )}
          <datalist id="class-options">
            {CLASSES.map((c) => (
              <option key={c.slug} value={c.name} />
            ))}
          </datalist>
          <div>
            <button type="button" className="btn" onClick={() => set('classes', [...draft.classes, { slug: '', level: 1, subclass: '', hitDie: null, casting: null, castingAbility: null }])}>
              Add class
            </button>
          </div>
        </div>
      </Group>

      <Group title="Ability scores" hint="Enter the final scores, including background and other increases.">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {ABILITIES.map((ability) => (
            <div key={ability}>
              <label htmlFor={`b-${ability}`} className="label">
                {ABILITY_NAMES[ability]}
              </label>
              <input
                id={`b-${ability}`}
                className="input text-center text-lg"
                inputMode="numeric"
                value={draft.abilityScores[ability]}
                onChange={(e) =>
                  set('abilityScores', { ...draft.abilityScores, [ability]: clampInt(e.target.value, 1, 30, 10) })
                }
              />
            </div>
          ))}
        </div>
      </Group>

      <Group title="Proficiencies">
        <p className="label">Saving throws</p>
        {startingClassIsCustom && (
          <p className="mb-1 text-sm text-muted">
            {className(draft.classes[0]!.slug)} is not a class the sheet knows: tick its saving throws here.
          </p>
        )}
        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1">
          {ABILITIES.map((ability) => {
            const fromClass = startingSaves.includes(ability)
            return (
              <label key={ability} className="flex min-h-8 items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={fromClass || draft.extraSaves.includes(ability)}
                  disabled={fromClass}
                  onChange={(e) =>
                    set(
                      'extraSaves',
                      e.target.checked ? [...draft.extraSaves, ability] : draft.extraSaves.filter((a: Ability) => a !== ability),
                    )
                  }
                />
                {ABILITY_NAMES[ability]}
                {fromClass && <span className="text-xs text-muted">(class)</span>}
              </label>
            )
          })}
        </div>

        <p className="label">
          Skills <span className="font-normal text-muted">(first box: proficient; second: expertise)</span>
        </p>
        <div className="mb-4 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {SKILLS.map((skill) => (
            <div key={skill.slug} className="flex min-h-8 items-center gap-2 text-sm">
              <input
                type="checkbox"
                aria-label={`${skill.name}: proficient`}
                checked={draft.skills.includes(skill.slug)}
                onChange={() => toggleSkill(skill.slug, 'skills')}
              />
              <input
                type="checkbox"
                aria-label={`${skill.name}: expertise`}
                checked={draft.expertise.includes(skill.slug)}
                onChange={() => toggleSkill(skill.slug, 'expertise')}
              />
              <span>
                {skill.name} <span className="text-xs uppercase text-muted">{skill.ability}</span>
              </span>
            </div>
          ))}
        </div>

        <label htmlFor="b-other" className="label">
          Armour, weapons, tools and languages
        </label>
        <textarea
          id="b-other"
          className="input min-h-20 py-2"
          value={draft.otherProficiencies}
          onChange={(e) => set('otherProficiencies', e.target.value)}
        />
      </Group>

      <Group title="Resources" hint="Limited-use features such as Second Wind. Spell slots and hit dice are tracked automatically.">
        <div className="grid gap-2">
          {draft.resources.map((row, index) => (
            <div key={row.id ?? `new-${index}`} className="grid grid-cols-[minmax(0,1fr)_4.5rem_8rem_auto] gap-2">
              <input
                className="input"
                aria-label={`Resource ${index + 1} name`}
                placeholder="Name"
                value={row.label}
                onChange={(e) => setRow('resources', index, { label: e.target.value })}
              />
              <input
                className="input"
                aria-label={`Resource ${index + 1} uses`}
                inputMode="numeric"
                placeholder="Uses"
                value={row.max ?? ''}
                onChange={(e) =>
                  setRow('resources', index, { max: e.target.value.trim() ? clampInt(e.target.value, 0, 99) : null })
                }
              />
              <select
                className="input"
                aria-label={`Resource ${index + 1} recharge`}
                value={row.recharge}
                onChange={(e) => setRow('resources', index, { recharge: e.target.value as Recharge })}
              >
                <option value="short">Short rest</option>
                <option value="long">Long rest</option>
                <option value="dawn">Dawn</option>
                <option value="manual">Manual</option>
              </select>
              <RemoveButton label={`Remove resource ${index + 1}`} onClick={() => removeRow('resources', index)} />
            </div>
          ))}
          <div>
            <button type="button" className="btn" onClick={() => set('resources', [...draft.resources, { label: '', max: 1, recharge: 'long' }])}>
              Add resource
            </button>
          </div>
        </div>
      </Group>

      <Group title="Inventory" hint="Equipped armour, shields and weapons feed armour class and the attack list.">
        <div className="grid gap-3">
          {draft.items.map((item, index) => (
            <ItemRow
              key={item.id ?? `new-${index}`}
              index={index}
              item={item}
              onChange={(patch) => setRow('items', index, patch)}
              onRemove={() => removeRow('items', index)}
            />
          ))}
          <div>
            <button
              type="button"
              className="btn"
              onClick={() => set('items', [...draft.items, { name: '', weight: 0, quantity: 1, equipped: false, attuned: false, notes: '' }])}
            >
              Add item
            </button>
          </div>
        </div>
      </Group>

      <Group title="Spells" hint="Type in the spells this character knows. Spell slots, save DC and attack bonus are calculated from the classes.">
        <SpellsEditor
          spells={draft.spells}
          classes={draft.classes}
          onChange={(index, patch) => setRow('spells', index, patch)}
          onRemove={(index) => removeRow('spells', index)}
          onAdd={(spell) => set('spells', [...draft.spells, spell])}
        />
      </Group>

      <Group title="Overrides" hint="For anything the sheet does not calculate: fighting styles, magic items, feats, house rules.">
        <div className="grid gap-2">
          {draft.overrides.map((row, index) => (
            <div key={row.id ?? `new-${index}`} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,12rem)_6rem_5rem_minmax(0,1fr)_auto]">
              <select
                className="input"
                aria-label={`Override ${index + 1} target`}
                value={row.target}
                onChange={(e) => setRow('overrides', index, { target: e.target.value })}
              >
                {OVERRIDE_TARGETS.map((target) => (
                  <option key={target.value} value={target.value}>
                    {target.label}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label={`Override ${index + 1} operation`}
                value={row.op}
                onChange={(e) => setRow('overrides', index, { op: e.target.value === 'set' ? 'set' : 'add' })}
              >
                <option value="add">Add</option>
                <option value="set">Set to</option>
              </select>
              <input
                className="input"
                aria-label={`Override ${index + 1} value`}
                inputMode="numeric"
                defaultValue={row.value}
                onBlur={(e) => setRow('overrides', index, { value: toInt(e.target.value, 0) })}
              />
              <input
                className="input"
                aria-label={`Override ${index + 1} reason`}
                placeholder="Reason, e.g. Defense fighting style"
                value={row.label}
                onChange={(e) => setRow('overrides', index, { label: e.target.value })}
              />
              <RemoveButton label={`Remove override ${index + 1}`} onClick={() => removeRow('overrides', index)} />
            </div>
          ))}
          <div>
            <button type="button" className="btn" onClick={() => set('overrides', [...draft.overrides, { target: 'ac', op: 'add', value: 1, label: '' }])}>
              Add override
            </button>
          </div>
        </div>
      </Group>

      <Group title="Features and notes" hint="Class features, species traits and feats, in your own words. Shown on the sheet as text.">
        <div className="grid gap-3">
          {draft.features.map((feature, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <input
                className="input font-medium"
                aria-label={`Feature ${index + 1} name`}
                placeholder="Feature name"
                value={feature.name}
                onChange={(e) => setRow('features', index, { name: e.target.value })}
              />
              <RemoveButton label={`Remove feature ${index + 1}`} onClick={() => removeRow('features', index)} />
              <textarea
                className="input col-span-2 min-h-16 py-2"
                aria-label={`Feature ${index + 1} description`}
                placeholder="What it does"
                value={feature.text}
                onChange={(e) => setRow('features', index, { text: e.target.value })}
              />
            </div>
          ))}
          <div>
            <button type="button" className="btn" onClick={() => set('features', [...draft.features, { name: '', text: '' }])}>
              Add feature
            </button>
          </div>
          <div>
            <label htmlFor="b-notes" className="label">
              Notes
            </label>
            <textarea id="b-notes" className="input min-h-24 py-2" value={draft.notesText} onChange={(e) => set('notesText', e.target.value)} />
          </div>
        </div>
      </Group>

      <ErrorNote error={save.error} />

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-border bg-bg px-4 py-3">
        <button type="button" className="btn" onClick={onDone} disabled={save.isPending}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={save.isPending || !draft.name.trim() || Boolean(repeatedClass)}>
          {save.isPending ? 'Saving…' : 'Save build'}
        </button>
      </div>
    </form>
  )
}
