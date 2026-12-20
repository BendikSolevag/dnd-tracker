import type { ReactNode } from 'react'

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  const id = `sheet-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <section aria-labelledby={id} className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 id={id} className="font-sans text-xs font-semibold uppercase tracking-wide text-muted">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** A row of pips: filled = still available. Tapping spends or regains one. */
export function Pips({
  label,
  max,
  used,
  disabled,
  onChange,
}: {
  label: string
  max: number
  used: number
  disabled: boolean
  onChange: (used: number) => void
}) {
  const remaining = Math.max(0, max - used)
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="btn min-h-9 px-2"
        disabled={disabled || remaining === 0}
        aria-label={`Use ${label}`}
        onClick={() => onChange(used + 1)}
      >
        Use
      </button>
      <span className="flex gap-1" role="img" aria-label={`${remaining} of ${max} left`}>
        {Array.from({ length: max }, (_, i) => (
          <span
            key={i}
            className={`size-3.5 rounded-full border border-accent ${i < remaining ? 'bg-accent' : 'bg-transparent'}`}
          />
        ))}
      </span>
      <button
        type="button"
        className="btn btn-ghost min-h-9 px-2"
        disabled={disabled || used === 0}
        aria-label={`Regain ${label}`}
        onClick={() => onChange(used - 1)}
      >
        +1
      </button>
    </div>
  )
}
