import { clampInt, RemoveButton, toInt } from './editorParts'
import type { BuildDraft } from './saveBuild'

type ItemDraft = BuildDraft['items'][number]
type ItemKind = 'gear' | 'weapon' | 'armor' | 'shield'

function kindOf(item: ItemDraft): ItemKind {
  return item.weapon ? 'weapon' : item.armor ? 'armor' : item.shield ? 'shield' : 'gear'
}

/** One inventory item in the build editor; weapons, armour and shields get their own extra fields. */
export function ItemRow({
  index,
  item,
  onChange,
  onRemove,
}: {
  index: number
  item: ItemDraft
  onChange: (patch: Partial<ItemDraft>) => void
  onRemove: () => void
}) {
  const kind = kindOf(item)
  const n = index + 1

  function setKind(next: ItemKind) {
    onChange({
      weapon:
        next === 'weapon'
          ? { damage: '1d6', damageType: '', ability: 'str', proficient: true, bonus: 0, properties: '' }
          : undefined,
      armor: next === 'armor' ? { base: 11, dex: 'full' } : undefined,
      shield: next === 'shield' ? { bonus: 2 } : undefined,
    })
  }

  return (
    <div className="grid gap-2 rounded-md border border-border p-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_4.5rem_5rem_auto]">
        <input
          className="input col-span-2 sm:col-span-1"
          aria-label={`Item ${n} name`}
          placeholder="Item name"
          value={item.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
        <select className="input" aria-label={`Item ${n} kind`} value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
          <option value="gear">Gear</option>
          <option value="weapon">Weapon</option>
          <option value="armor">Armour</option>
          <option value="shield">Shield</option>
        </select>
        <input
          className="input"
          aria-label={`Item ${n} quantity`}
          inputMode="numeric"
          title="Quantity"
          value={item.quantity}
          onChange={(e) => onChange({ quantity: Math.max(0, toInt(e.target.value, 0)) })}
        />
        <input
          className="input"
          aria-label={`Item ${n} weight in pounds, each`}
          inputMode="decimal"
          title="Weight each (lb)"
          placeholder="lb"
          defaultValue={item.weight || ''}
          onBlur={(e) => onChange({ weight: Math.max(0, Number.parseFloat(e.target.value) || 0) })}
        />
        <RemoveButton label={`Remove item ${n}`} onClick={onRemove} />
      </div>

      {item.weapon && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[6rem_minmax(0,8rem)_9rem_5rem_minmax(0,1fr)]">
          <input
            className="input"
            aria-label={`Item ${n} damage dice`}
            placeholder="1d8"
            value={item.weapon.damage}
            onChange={(e) => onChange({ weapon: { ...item.weapon!, damage: e.target.value } })}
          />
          <input
            className="input"
            aria-label={`Item ${n} damage type`}
            placeholder="slashing"
            value={item.weapon.damageType}
            onChange={(e) => onChange({ weapon: { ...item.weapon!, damageType: e.target.value } })}
          />
          <select
            className="input"
            aria-label={`Item ${n} attack ability`}
            value={item.weapon.ability}
            onChange={(e) => onChange({ weapon: { ...item.weapon!, ability: e.target.value as 'str' | 'dex' | 'finesse' } })}
          >
            <option value="str">Strength</option>
            <option value="dex">Dexterity</option>
            <option value="finesse">Finesse (best)</option>
          </select>
          <input
            className="input"
            aria-label={`Item ${n} magic bonus`}
            inputMode="numeric"
            title="Magic bonus"
            placeholder="+0"
            defaultValue={item.weapon.bonus || ''}
            onBlur={(e) => onChange({ weapon: { ...item.weapon!, bonus: toInt(e.target.value, 0) } })}
          />
          <input
            className="input col-span-2 sm:col-span-1"
            aria-label={`Item ${n} properties`}
            placeholder="Properties, e.g. Versatile (1d10)"
            value={item.weapon.properties}
            onChange={(e) => onChange({ weapon: { ...item.weapon!, properties: e.target.value } })}
          />
        </div>
      )}

      {item.armor && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[8rem_minmax(0,16rem)]">
          <input
            className="input"
            aria-label={`Item ${n} base armour class`}
            inputMode="numeric"
            title="Base armour class"
            value={item.armor.base}
            onChange={(e) => onChange({ armor: { ...item.armor!, base: clampInt(e.target.value, 0, 30, 10) } })}
          />
          <select
            className="input"
            aria-label={`Item ${n} armour weight`}
            value={item.armor.dex}
            onChange={(e) => onChange({ armor: { ...item.armor!, dex: e.target.value as 'full' | 'max2' | 'none' } })}
          >
            <option value="full">Light: add Dexterity</option>
            <option value="max2">Medium: Dexterity, max +2</option>
            <option value="none">Heavy: no Dexterity</option>
          </select>
        </div>
      )}

      {item.shield && (
        <div className="grid grid-cols-[8rem] gap-2">
          <input
            className="input"
            aria-label={`Item ${n} shield bonus`}
            inputMode="numeric"
            title="Shield bonus to armour class"
            value={item.shield.bonus}
            onChange={(e) => onChange({ shield: { bonus: clampInt(e.target.value, 0, 10, 2) } })}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {kind !== 'gear' && (
          <label className="flex min-h-8 items-center gap-1.5 text-sm">
            <input type="checkbox" checked={item.equipped} onChange={(e) => onChange({ equipped: e.target.checked })} />
            Equipped
          </label>
        )}
        {item.weapon && (
          <label className="flex min-h-8 items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={item.weapon.proficient}
              onChange={(e) => onChange({ weapon: { ...item.weapon!, proficient: e.target.checked } })}
            />
            Proficient
          </label>
        )}
        <label className="flex min-h-8 items-center gap-1.5 text-sm">
          <input type="checkbox" checked={item.attuned} onChange={(e) => onChange({ attuned: e.target.checked })} />
          Attuned
        </label>
        <input
          className="input min-w-40 flex-1"
          aria-label={`Item ${n} notes`}
          placeholder="Notes"
          value={item.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
        />
      </div>
    </div>
  )
}
