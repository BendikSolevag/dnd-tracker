import { isPageType, PAGE_TYPE_LABELS } from './doc'

export function TypeBadge({ type }: { type: string }) {
  return (
    <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted">
      {isPageType(type) ? PAGE_TYPE_LABELS[type].one : type}
    </span>
  )
}

export function DmOnlyBadge() {
  return (
    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-text">DM only</span>
  )
}
