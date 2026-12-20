import * as Dialog from '@radix-ui/react-dialog'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaignContext } from '@/features/campaigns/CampaignLayout'
import { useCreatePage, useWikiPages, useWikiSearch, type Visibility, type WikiPageListItem } from './api'
import { DmOnlyBadge } from './Badges'
import { isPageType, PAGE_TYPE_LABELS, PAGE_TYPES, type PageType } from './doc'

export function WikiIndexPage() {
  const { campaign, isDm } = useCampaignContext()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const typeParam = params.get('type') ?? ''
  const typeFilter = isPageType(typeParam) ? typeParam : null

  const { data: pages, isPending, error } = useWikiPages(campaign.id)
  const search = useWikiSearch(campaign.id, query)

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const needle = query.trim().toLowerCase()
  const matchedIds = new Set(search.data ?? [])
  const visible = (pages ?? []).filter(
    (page) =>
      (!typeFilter || page.type === typeFilter) &&
      (!needle || page.title.toLowerCase().includes(needle) || matchedIds.has(page.id)),
  )
  const typesInUse = PAGE_TYPES.filter((type) => pages?.some((page) => page.type === type))
  const groups = PAGE_TYPES.map((type) => ({ type, pages: visible.filter((page) => page.type === type) })).filter(
    (group) => group.pages.length > 0,
  )

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <label htmlFor="wiki-search" className="sr-only">
            Search the wiki
          </label>
          <input
            id="wiki-search"
            type="search"
            className="input"
            placeholder="Search pages…"
            value={query}
            onChange={(e) => setParam('q', e.target.value)}
          />
        </div>
        <NewPageDialog campaignSlug={campaign.slug} campaignId={campaign.id} isDm={isDm} defaultType={typeFilter} />
      </div>

      {typesInUse.length > 1 && (
        <div role="group" aria-label="Filter by type" className="mb-6 flex flex-wrap gap-2">
          <FilterChip active={!typeFilter} onClick={() => setParam('type', '')}>
            All
          </FilterChip>
          {typesInUse.map((type) => (
            <FilterChip key={type} active={typeFilter === type} onClick={() => setParam('type', type)}>
              {PAGE_TYPE_LABELS[type].many}
            </FilterChip>
          ))}
        </div>
      )}

      {isPending && <p className="text-muted">Loading pages…</p>}
      <ErrorNote error={error ?? search.error} />

      {pages?.length === 0 && (
        <div className="card px-6 py-12 text-center">
          <p className="font-display text-xl">The wiki is empty</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Create the first page: a town, an NPC, or the log of your last session.
          </p>
        </div>
      )}

      {pages && pages.length > 0 && visible.length === 0 && (
        <p className="text-muted">No pages match{needle ? ` “${query.trim()}”` : ''}.</p>
      )}

      <div className="grid gap-8">
        {groups.map((group) => (
          <section key={group.type} aria-labelledby={`group-${group.type}`}>
            <h2 id={`group-${group.type}`} className="mb-2 text-xl font-semibold">
              {PAGE_TYPE_LABELS[group.type].many}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {group.pages.map((page) => (
                <PageCard key={page.id} page={page} campaignSlug={campaign.slug} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

function PageCard({ page, campaignSlug }: { page: WikiPageListItem; campaignSlug: string }) {
  return (
    <li>
      <Link
        to={`/c/${campaignSlug}/wiki/${page.slug}`}
        className="card block h-full px-4 py-3 transition-colors hover:border-accent hover:bg-surface-2"
      >
        <span className="flex items-center gap-2">
          <span className="font-display text-lg font-semibold">{page.title}</span>
          {page.visibility === 'dm_only' && <DmOnlyBadge />}
        </span>
        {page.summary && <span className="mt-0.5 block text-sm text-muted">{page.summary}</span>}
      </Link>
    </li>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-8 rounded-full border px-3 text-sm ${
        active ? 'border-accent bg-accent text-accent-text' : 'border-border bg-surface hover:bg-surface-2'
      }`}
    >
      {children}
    </button>
  )
}

function NewPageDialog({
  campaignId,
  campaignSlug,
  isDm,
  defaultType,
}: {
  campaignId: string
  campaignSlug: string
  isDm: boolean
  defaultType: PageType | null
}) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [type, setType] = useState<PageType>('location')
  const [visibility, setVisibility] = useState<Visibility>('players')
  const create = useCreatePage(campaignId)
  const navigate = useNavigate()

  function onOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      setTitle('')
      setType(defaultType ?? 'location')
      setVisibility('players')
      create.reset()
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    create.mutate(
      { title, type, visibility },
      { onSuccess: ({ slug }) => navigate(`/c/${campaignSlug}/wiki/${slug}?edit=1`) },
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger className="btn btn-primary">New page</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 p-6 shadow-xl">
          <Dialog.Title className="text-xl font-semibold">New page</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">
            Name it now; you write the content next.
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-5 grid gap-4">
            <div>
              <label htmlFor="new-page-title" className="label">
                Title
              </label>
              <input
                id="new-page-title"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                required
                autoComplete="off"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-page-type" className="label">
                  Type
                </label>
                <select
                  id="new-page-type"
                  className="input"
                  value={type}
                  onChange={(e) => setType(e.target.value as PageType)}
                >
                  {PAGE_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {PAGE_TYPE_LABELS[value].one}
                    </option>
                  ))}
                </select>
              </div>
              {isDm && (
                <div>
                  <label htmlFor="new-page-visibility" className="label">
                    Who can see it
                  </label>
                  <select
                    id="new-page-visibility"
                    className="input"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as Visibility)}
                  >
                    <option value="players">Everyone</option>
                    <option value="dm_only">DM only</option>
                  </select>
                </div>
              )}
            </div>
            <ErrorNote error={create.error} />
            <div className="flex justify-end gap-2">
              <Dialog.Close className="btn">Cancel</Dialog.Close>
              <button type="submit" className="btn btn-primary" disabled={create.isPending || !title.trim()}>
                {create.isPending ? 'Creating…' : 'Create page'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
