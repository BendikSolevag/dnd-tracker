import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useUser } from '@/app/auth'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaignContext } from '@/features/campaigns/CampaignLayout'
import { useWikiPages } from '@/features/wiki/api'
import { ABILITIES, ABILITY_NAMES, CONDITIONS, formatModifier, type Currency } from '@/rules-engine'
import { classSummary, isSlotKey, useCharacter, useDeleteCharacter, type CharacterModel, type Recharge } from './api'
import { BuildEditor } from './BuildEditor'
import { useCharacterActions, type CharacterActions as Actions } from './playActions'
import { Pips, Section } from './sheetParts'
import { SpellsSection } from './Spells'

export function CharacterSheetPage() {
  const { id = '' } = useParams()
  const { campaign, isDm } = useCampaignContext()
  const user = useUser()
  const [params, setParams] = useSearchParams()
  const { data: character, isPending, error } = useCharacter(id)
  const partyHome = `/c/${campaign.slug}/characters`

  if (isPending) return <p className="text-muted">Loading sheet…</p>
  if (error) return <ErrorNote error={error} />
  if (!character || character.campaignId !== campaign.id) {
    return (
      <p className="text-muted">
        This character does not exist.{' '}
        <Link to={partyHome} className="underline">
          Back to the party
        </Link>
      </p>
    )
  }

  const canEdit = isDm || character.ownerId === user.id
  const editing = canEdit && params.get('edit') === '1'
  const setEditing = (on: boolean) => setParams(on ? { edit: '1' } : {}, { replace: true })

  return (
    <div>
      <p className="mb-3 text-sm">
        <Link to={partyHome} className="text-muted underline">
          ← Party
        </Link>
      </p>
      {editing ? (
        <BuildEditor key={character.id} character={character} onDone={() => setEditing(false)} />
      ) : (
        <PlaySheet character={character} canEdit={canEdit} onEdit={() => setEditing(true)} partyHome={partyHome} />
      )}
    </div>
  )
}

// --- Small building blocks -------------------------------------------------------

function Stat({ label, value, title }: { label: string; value: ReactNode; title?: string }) {
  return (
    <div className="rounded-md bg-surface-2 px-2 py-2 text-center" title={title}>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  )
}

// --- The sheet ---------------------------------------------------------------------

function PlaySheet({
  character,
  canEdit,
  onEdit,
  partyHome,
}: {
  character: CharacterModel
  canEdit: boolean
  onEdit: () => void
  partyHome: string
}) {
  const { campaign } = useCampaignContext()
  const actions = useCharacterActions(character)
  const { data: pages } = useWikiPages(campaign.id)
  const wikiPage = pages?.find((p) => p.id === character.wikiPageId)
  const { sheet } = character
  const locked = !canEdit || actions.pending
  const identity = [character.species, classSummary(character.classes)].filter(Boolean).join(' ')

  return (
    <article className="grid gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-3xl font-semibold sm:text-4xl">{character.name}</h2>
          <p className="text-muted">
            {identity || 'No class yet'}
            {character.background && ` · ${character.background}`}
          </p>
          {wikiPage && (
            <Link to={`/c/${campaign.slug}/wiki/${wikiPage.slug}`} className="text-sm underline">
              Wiki page
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn ${character.inspiration ? 'btn-primary' : ''}`}
            aria-pressed={character.inspiration}
            disabled={locked}
            onClick={() => actions.patch({ inspiration: !character.inspiration })}
          >
            {character.inspiration ? '★ Inspired' : '☆ Inspiration'}
          </button>
          {canEdit && (
            <button type="button" className="btn" onClick={onEdit}>
              Edit build
            </button>
          )}
        </div>
      </header>

      {!canEdit && (
        <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-muted">
          You can look at this sheet, but only its player and the DM can change it.
        </p>
      )}
      <ErrorNote error={actions.error} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          <Vitals character={character} actions={actions} locked={locked} />
          <Abilities character={character} />
          <Attacks character={character} />
          <SpellsSection character={character} actions={actions} locked={locked} />
          <Resources character={character} actions={actions} locked={locked} />
          <Inventory character={character} actions={actions} locked={locked} canEdit={canEdit} />
          <Features character={character} actions={actions} locked={locked} canEdit={canEdit} />
        </div>
        <div className="grid content-start gap-4">
          <Skills character={character} />
          <Conditions character={character} actions={actions} locked={locked} />
          <Rests actions={actions} locked={locked} />
          {canEdit && <DeleteSheet character={character} partyHome={partyHome} />}
        </div>
      </div>

      <p className="text-xs text-muted">
        Level {sheet.level} · {character.xp} XP · {character.input.ruleset} rules. Numbers are calculated from the
        build; use an override in “Edit build” for anything the sheet does not know about.
      </p>
    </article>
  )
}

function Vitals({ character, actions, locked }: { character: CharacterModel; actions: Actions; locked: boolean }) {
  const { sheet } = character
  const [amount, setAmount] = useState('')
  const value = Number.parseInt(amount, 10)
  const valid = Number.isFinite(value) && value > 0
  const apply = (fn: (n: number) => void) => {
    if (!valid) return
    fn(value)
    setAmount('')
  }
  const down = character.hpCurrent <= 0
  const hpPercent = Math.max(0, Math.min(100, (character.hpCurrent / sheet.hpMax) * 100))

  return (
    <Section title="Hit points">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-5xl font-semibold tabular-nums">
            {character.hpCurrent}
            <span className="text-2xl text-muted"> / {sheet.hpMax}</span>
          </p>
          {character.hpTemp > 0 && <p className="text-sm text-muted">+{character.hpTemp} temporary</p>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="hp-amount" className="label">
              Amount
            </label>
            <input
              id="hp-amount"
              className="input w-24 text-lg"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              disabled={locked}
            />
          </div>
          <button type="button" className="btn btn-danger" disabled={locked || !valid} onClick={() => apply(actions.damage)}>
            Damage
          </button>
          <button type="button" className="btn" disabled={locked || !valid} onClick={() => apply(actions.heal)}>
            Heal
          </button>
          <button type="button" className="btn" disabled={locked || !valid} onClick={() => apply(actions.setTemp)}>
            Temp
          </button>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <div className="h-full bg-accent transition-[width]" style={{ width: `${hpPercent}%` }} />
      </div>

      {down && (
        <div className="mt-4 rounded-md border border-danger/50 p-3">
          <p className="mb-2 text-sm font-medium text-danger">At 0 hit points: death saving throws</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['successes', 'failures'] as const).map((kind) => (
              <div key={kind} className="flex items-center gap-2">
                <span className="w-20 text-sm capitalize">{kind}</span>
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={locked}
                    aria-label={`${n} ${kind}`}
                    aria-pressed={character.deathSaves[kind] >= n}
                    onClick={() =>
                      actions.patch({
                        death_saves: {
                          ...character.deathSaves,
                          [kind]: character.deathSaves[kind] === n ? n - 1 : n,
                        },
                      })
                    }
                    className={`size-8 rounded-full border-2 ${
                      character.deathSaves[kind] >= n
                        ? kind === 'failures'
                          ? 'border-danger bg-danger'
                          : 'border-accent bg-accent'
                        : 'border-border'
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
        <Stat label="Armour class" value={sheet.ac.value} title={sheet.ac.breakdown} />
        <Stat label="Initiative" value={formatModifier(sheet.initiative)} />
        <Stat label="Speed" value={`${sheet.speed} ft`} />
        <Stat label="Proficiency" value={formatModifier(sheet.proficiencyBonus)} />
        <Stat label="Passive Perception" value={sheet.passive.perception} />
      </div>
      <p className="mt-2 text-xs text-muted">AC: {sheet.ac.breakdown}</p>
    </Section>
  )
}

function Abilities({ character }: { character: CharacterModel }) {
  const { sheet } = character
  return (
    <Section title="Abilities and saving throws">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ABILITIES.map((ability) => (
          <div key={ability} className="rounded-md bg-surface-2 px-2 py-2 text-center">
            <div className="text-xs font-medium uppercase text-muted" title={ABILITY_NAMES[ability]}>
              {ability}
            </div>
            <div className="text-2xl font-semibold tabular-nums">{formatModifier(sheet.abilities[ability].mod)}</div>
            <div className="text-xs text-muted">{sheet.abilities[ability].score}</div>
            <div className="mt-1 border-t border-border pt-1 text-sm tabular-nums">
              <span className="sr-only">{ABILITY_NAMES[ability]} save </span>
              <span aria-hidden>Save </span>
              {formatModifier(sheet.saves[ability].bonus)}
              {sheet.saves[ability].proficient && (
                <span className="text-accent" title="Proficient">
                  {' '}
                  ●
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      {character.otherProficiencies && (
        <p className="mt-3 whitespace-pre-line text-sm text-muted">{character.otherProficiencies}</p>
      )}
    </Section>
  )
}

function Skills({ character }: { character: CharacterModel }) {
  const { sheet } = character
  return (
    <Section title="Skills">
      <ul className="grid gap-0.5 text-sm">
        {sheet.skills.map((skill) => (
          <li key={skill.slug} className="flex items-center gap-2 py-0.5">
            <span className="w-4 text-center text-accent" aria-hidden>
              {skill.expertise ? '◆' : skill.proficient ? '●' : '○'}
            </span>
            <span className="flex-1">
              {skill.name} <span className="text-xs uppercase text-muted">{skill.ability}</span>
              {skill.proficient && <span className="sr-only">{skill.expertise ? ' (expertise)' : ' (proficient)'}</span>}
            </span>
            <span className="font-semibold tabular-nums">{formatModifier(skill.bonus)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-border pt-2 text-xs text-muted">
        Passive Perception {sheet.passive.perception} · Investigation {sheet.passive.investigation} · Insight{' '}
        {sheet.passive.insight}
      </p>
    </Section>
  )
}

function Attacks({ character }: { character: CharacterModel }) {
  const { sheet } = character
  return (
    <Section title="Attacks">
      {sheet.attacks.length === 0 ? (
        <p className="text-sm text-muted">No weapon equipped. Add one under “Edit build” and mark it equipped.</p>
      ) : (
        <ul className="divide-y divide-border">
          {sheet.attacks.map((attack, index) => (
            <li key={index} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2">
              <span className="min-w-28 flex-1 font-medium">{attack.name}</span>
              <span className="tabular-nums">
                <span className="text-lg font-semibold">{formatModifier(attack.toHit)}</span>{' '}
                <span className="text-sm text-muted">to hit</span>
              </span>
              <span className="tabular-nums">{attack.damage}</span>
              {attack.properties && <span className="w-full text-xs text-muted">{attack.properties}</span>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

const RECHARGE_LABEL: Record<Recharge, string> = { short: 'short rest', long: 'long rest', dawn: 'dawn', manual: 'manual' }

function Resources({ character, actions, locked }: { character: CharacterModel; actions: Actions; locked: boolean }) {
  const { sheet } = character
  const manual = character.resources.filter((r) => !isSlotKey(r.key))

  return (
    <Section title="Resources">
      <ul className="grid gap-3">
        {manual.map((resource) => (
          <li key={resource.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-medium">{resource.label}</span>{' '}
              <span className="text-xs text-muted">· {RECHARGE_LABEL[resource.recharge]}</span>
            </span>
            {resource.max ? (
              <Pips
                label={resource.label}
                max={resource.max}
                used={resource.used}
                disabled={locked}
                onChange={(next) => actions.setUsed(resource.key, next)}
              />
            ) : (
              <span className="text-sm text-muted">no limit set</span>
            )}
          </li>
        ))}
        {sheet.hitDice.map(({ die, total }) => {
          const spent = Math.min(total, character.hitDiceSpent[die] ?? 0)
          return (
            <li key={die} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-medium">Hit dice ({die})</span>{' '}
                <span className="text-xs text-muted">
                  · roll {die} {formatModifier(sheet.abilities.con.mod)} and heal that much
                </span>
              </span>
              <Pips
                label={`${die} hit die`}
                max={total}
                used={spent}
                disabled={locked}
                onChange={(next) =>
                  next > spent
                    ? actions.spendHitDie(die)
                    : actions.patch({ hit_dice_spent: { ...character.hitDiceSpent, [die]: next } })
                }
              />
            </li>
          )
        })}
      </ul>
      {manual.length === 0 && sheet.hitDice.length === 0 && (
        <p className="text-sm text-muted">Nothing to track yet.</p>
      )}
    </Section>
  )
}

function Conditions({ character, actions, locked }: { character: CharacterModel; actions: Actions; locked: boolean }) {
  const active = new Set(character.conditions)
  const toggle = (condition: string) => {
    const next = new Set(active)
    if (next.has(condition)) next.delete(condition)
    else next.add(condition)
    actions.patch({ conditions: [...next].sort() })
  }
  return (
    <Section title="Conditions">
      <div className="flex flex-wrap gap-1.5">
        {CONDITIONS.map((condition) => (
          <button
            key={condition}
            type="button"
            disabled={locked}
            aria-pressed={active.has(condition)}
            onClick={() => toggle(condition)}
            className={`min-h-8 rounded-full border px-2.5 text-sm ${
              active.has(condition) ? 'border-accent bg-accent text-accent-text' : 'border-border hover:bg-surface-2'
            }`}
          >
            {condition}
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-sm font-medium">Exhaustion</span>
        <span className="flex items-center gap-2">
          <button
            type="button"
            className="btn min-h-9 px-3"
            disabled={locked || character.exhaustion === 0}
            aria-label="Reduce exhaustion"
            onClick={() => actions.patch({ exhaustion: character.exhaustion - 1 })}
          >
            −
          </button>
          <span className="w-6 text-center text-lg font-semibold tabular-nums">{character.exhaustion}</span>
          <button
            type="button"
            className="btn min-h-9 px-3"
            disabled={locked || character.exhaustion >= 6}
            aria-label="Add exhaustion"
            onClick={() => actions.patch({ exhaustion: character.exhaustion + 1 })}
          >
            +
          </button>
        </span>
      </div>
    </Section>
  )
}

function Rests({ actions, locked }: { actions: Actions; locked: boolean }) {
  const [confirming, setConfirming] = useState<'short' | 'long' | null>(null)
  const run = () => {
    if (confirming === 'short') actions.shortRest()
    if (confirming === 'long') actions.longRest()
    setConfirming(null)
  }
  return (
    <Section title="Rest">
      {confirming ? (
        <div className="grid gap-2">
          <p className="text-sm">
            {confirming === 'short'
              ? 'Short rest: resets short-rest resources and pact slots. Spend hit dice yourself.'
              : 'Long rest: full hit points, all short- and long-rest resources and spell slots, hit dice back, one less exhaustion.'}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={() => setConfirming(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={run}>
              Take {confirming} rest
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={locked} onClick={() => setConfirming('short')}>
            Short rest
          </button>
          <button type="button" className="btn" disabled={locked} onClick={() => setConfirming('long')}>
            Long rest
          </button>
        </div>
      )}
    </Section>
  )
}

const COINS: (keyof Currency)[] = ['pp', 'gp', 'ep', 'sp', 'cp']

function AddItem({ actions, locked }: { actions: Actions; locked: boolean }) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [weight, setWeight] = useState('')
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    actions.addItem({
      name,
      quantity: Math.max(0, Number.parseInt(quantity, 10) || 1),
      weight: Math.max(0, Number.parseFloat(weight.replace(',', '.')) || 0),
    })
    setName('')
    setQuantity('1')
    setWeight('')
  }
  return (
    <form onSubmit={add} className="mt-3 border-t border-border pt-3">
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_4.5rem_auto] gap-2">
        <input className="input" aria-label="New item name" placeholder="Add an item" value={name} maxLength={120} disabled={locked} onChange={(e) => setName(e.target.value)} />
        <input className="input px-1 text-center" aria-label="New item quantity" title="Quantity" inputMode="numeric" value={quantity} disabled={locked} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ''))} />
        <input className="input px-1 text-center" aria-label="New item weight in pounds, each" title="Weight each (lb)" placeholder="lb" inputMode="decimal" value={weight} disabled={locked} onChange={(e) => setWeight(e.target.value)} />
        <button type="submit" className="btn" disabled={locked || !name.trim()}>
          Add
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">Weapons, armour and shields get their numbers under “Edit build”.</p>
    </form>
  )
}

function Inventory({
  character,
  actions,
  locked,
  canEdit,
}: {
  character: CharacterModel
  actions: Actions
  locked: boolean
  canEdit: boolean
}) {
  const [openItem, setOpenItem] = useState<string | null>(null)
  const { sheet } = character
  const over = sheet.carrying.weight > sheet.carrying.capacity
  return (
    <Section
      title="Inventory"
      aside={
        <span className={`text-xs ${over ? 'font-semibold text-danger' : 'text-muted'}`}>
          {sheet.carrying.weight} / {sheet.carrying.capacity} lb · attuned {sheet.attunement.used}/{sheet.attunement.max}
        </span>
      }
    >
      {character.items.length === 0 ? (
        <p className="text-sm text-muted">Nothing carried.</p>
      ) : (
        <ul className="divide-y divide-border">
          {character.items.map((item) => {
            const wearable = Boolean(item.armor || item.shield || item.weapon)
            const open = openItem === item.id
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="min-w-32 flex-1">
                  <span className="font-medium">{item.name}</span>
                  {item.notes && <span className="block text-xs text-muted">{item.notes}</span>}
                </span>
                <span className="text-xs text-muted tabular-nums">{Math.round(item.weight * item.quantity * 100) / 100} lb</span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    className="btn min-h-8 px-2.5"
                    disabled={locked || item.quantity === 0}
                    aria-label={`One fewer ${item.name}`}
                    onClick={() => actions.setItem(item.id, { quantity: item.quantity - 1 })}
                  >
                    −
                  </button>
                  <span className="w-7 text-center font-semibold tabular-nums" aria-label={`${item.quantity} carried`}>
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    className="btn min-h-8 px-2.5"
                    disabled={locked}
                    aria-label={`One more ${item.name}`}
                    onClick={() => actions.setItem(item.id, { quantity: item.quantity + 1 })}
                  >
                    +
                  </button>
                </span>
                {wearable && (
                  <button
                    type="button"
                    disabled={locked}
                    aria-pressed={item.equipped}
                    onClick={() => actions.setItem(item.id, { equipped: !item.equipped })}
                    className={`min-h-8 rounded-full border px-2.5 text-xs ${
                      item.equipped ? 'border-accent bg-accent text-accent-text' : 'border-border hover:bg-surface-2'
                    }`}
                  >
                    {item.equipped ? 'Equipped' : 'Equip'}
                  </button>
                )}
                {item.attuned && !open && <span className="text-xs text-accent">Attuned</span>}
                {canEdit && (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-8 px-2"
                    aria-expanded={open}
                    aria-label={`More for ${item.name}`}
                    onClick={() => setOpenItem(open ? null : item.id)}
                  >
                    ⋯
                  </button>
                )}
                {open && (
                  <span className="flex w-full flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={locked}
                      aria-pressed={item.attuned}
                      onClick={() => actions.setItem(item.id, { attuned: !item.attuned })}
                      className={`min-h-8 rounded-full border px-2.5 text-xs ${
                        item.attuned ? 'border-accent bg-accent text-accent-text' : 'border-border hover:bg-surface-2'
                      }`}
                    >
                      {item.attuned ? 'Attuned' : 'Attune'}
                    </button>
                    <button type="button" className="btn btn-danger min-h-8 px-2.5 text-xs" disabled={locked} onClick={() => actions.removeItem(item.id)}>
                      Remove from inventory
                    </button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {canEdit && <AddItem actions={actions} locked={locked} />}
      <div className="mt-3 grid grid-cols-5 gap-2 border-t border-border pt-3">
        {COINS.map((coin) => (
          <CoinInput
            key={`${coin}:${character.currency[coin]}`}
            coin={coin}
            value={character.currency[coin]}
            disabled={locked}
            onCommit={(next) => actions.patch({ currency: { ...character.currency, [coin]: next } })}
          />
        ))}
      </div>
    </Section>
  )
}

function CoinInput({
  coin,
  value,
  disabled,
  onCommit,
}: {
  coin: string
  value: number
  disabled: boolean
  onCommit: (value: number) => void
}) {
  const [text, setText] = useState(String(value))
  const commit = () => {
    const next = Number.parseInt(text, 10)
    if (Number.isFinite(next) && next >= 0 && next !== value) onCommit(next)
    else setText(String(value))
  }
  return (
    <label className="text-center text-xs uppercase text-muted">
      {coin}
      <input
        className="input mt-0.5 px-1 text-center text-base text-text"
        inputMode="numeric"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  )
}

function Features({
  character,
  actions,
  locked,
  canEdit,
}: {
  character: CharacterModel
  actions: Actions
  locked: boolean
  canEdit: boolean
}) {
  const { features, text } = character.notes
  // Null while reading; the text being typed while editing.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Section
      title="Features and notes"
      aside={
        canEdit && draft === null ? (
          <button type="button" className="text-xs text-muted underline" disabled={locked} onClick={() => setDraft(text)}>
            Edit notes
          </button>
        ) : undefined
      }
    >
      {features.length === 0 && !text && draft === null && (
        <p className="text-sm text-muted">
          Class features, traits and feats go under “Edit build”. Use “Edit notes” for anything you want to jot down
          during play.
        </p>
      )}
      <dl className="grid gap-3">
        {features.map((feature, index) => (
          <div key={index}>
            <dt className="font-medium">{feature.name}</dt>
            <dd className="whitespace-pre-line text-sm text-muted">{feature.text}</dd>
          </div>
        ))}
      </dl>
      {draft === null ? (
        text && <p className="mt-3 whitespace-pre-line border-t border-border pt-3 text-sm">{text}</p>
      ) : (
        <div className="mt-3 grid gap-2 border-t border-border pt-3">
          <textarea
            className="input min-h-32 py-2"
            aria-label="Notes"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={locked}
              onClick={() => {
                if (draft !== text) actions.setNotes(draft)
                setDraft(null)
              }}
            >
              Save notes
            </button>
          </div>
        </div>
      )}
    </Section>
  )
}

function DeleteSheet({ character, partyHome }: { character: CharacterModel; partyHome: string }) {
  const remove = useDeleteCharacter(character)
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="text-sm">
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => setConfirming(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate(undefined, { onSuccess: () => navigate(partyHome, { replace: true }) })}
          >
            Delete {character.name} for good
          </button>
        </div>
      ) : (
        <button type="button" className="text-muted underline" onClick={() => setConfirming(true)}>
          Delete this sheet
        </button>
      )}
      <ErrorNote error={remove.error} />
    </div>
  )
}
