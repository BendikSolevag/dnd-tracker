// Small pieces shared by the build editor's sections.

export function toInt(text: string, fallback: number): number {
  const value = Number.parseInt(text, 10)
  return Number.isFinite(value) ? value : fallback
}

/** Parses typed text as a whole number kept within [min, max]; `fallback` is used when it is not a number. */
export function clampInt(text: string, min: number, max: number, fallback = min): number {
  return Math.max(min, Math.min(max, toInt(text, fallback)))
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-ghost px-3" aria-label={label} title={label} onClick={onClick}>
      ✕
    </button>
  )
}
