import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaignContext } from '@/features/campaigns/CampaignLayout'
import {
  useBacklinks,
  useCreatePage,
  useDeletePage,
  useRevisions,
  useSavePage,
  useWikiPage,
  useWikiPages,
  type Visibility,
  type WikiPage as WikiPageData,
} from './api'
import { DmOnlyBadge, TypeBadge } from './Badges'
import {
  EMPTY_DOC,
  isEmptyDoc,
  isPageType,
  PAGE_TYPE_LABELS,
  PAGE_TYPES,
  parseAttributes,
  type DocNode,
  type PageAttribute,
  type PageType,
} from './doc'
import { formatHeight, isFigureType, MAX_HEIGHT_CM } from './figure'
import { ModelPanel } from './ModelPanel'
import { RichText } from './RichText'
import type { WikiLinkOptions } from './wikiLink'

function titleFromSlug(slug: string): string {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function WikiPage() {
  const { slug = '' } = useParams()
  const { campaign, isDm } = useCampaignContext()
  const [params, setParams] = useSearchParams()
  const editing = params.get('edit') === '1'

  const { data: page, isPending, error } = useWikiPage(campaign.id, slug)
  const { data: allPages } = useWikiPages(campaign.id)

  // Recreated when the set of pages changes, so missing-link styling stays right.
  const slugKey = (allPages ?? []).map((p) => p.slug).join('|')
  const links = useMemo<WikiLinkOptions>(() => {
    const known = new Set(slugKey ? slugKey.split('|') : [])
    return {
      hrefFor: (target) => `/c/${campaign.slug}/wiki/${target}`,
      // Until the list has loaded, assume links are fine rather than flashing them as missing.
      exists: (target) => known.size === 0 || known.has(target),
    }
  }, [campaign.slug, slugKey])

  const wikiHome = `/c/${campaign.slug}/wiki`

  if (isPending) return <p className="text-muted">Loading page…</p>
  if (error) return <ErrorNote error={error} />
  if (!page) return <MissingPage slug={slug} wikiHome={wikiHome} campaignId={campaign.id} />

  const setEditing = (on: boolean) => setParams(on ? { edit: '1' } : {}, { replace: true })

  return (
    <div>
      <p className="mb-3 text-sm">
        <Link to={wikiHome} className="text-muted underline">
          ← All pages
        </Link>
      </p>
      {editing ? (
        <PageEditor
          key={page.id}
          page={page}
          isDm={isDm}
          links={links}
          onDone={() => setEditing(false)}
        />
      ) : (
        <PageView
          key={`${page.id}:${page.updated_at}:${slugKey}`}
          page={page}
          isDm={isDm}
          links={links}
          wikiHome={wikiHome}
          onEdit={() => setEditing(true)}
        />
      )}
    </div>
  )
}

// --- Missing -------------------------------------------------------------------

function MissingPage({ slug, wikiHome, campaignId }: { slug: string; wikiHome: string; campaignId: string }) {
  const create = useCreatePage(campaignId)
  const navigate = useNavigate()
  const title = titleFromSlug(slug)
  const validSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)

  return (
    <div className="card px-6 py-12 text-center">
      <h2 className="text-2xl font-semibold">There is no page called “{title}” yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        Something links here, but nobody has written it. If you expected a page, it may be visible to the DM
        only.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Link to={wikiHome} className="btn">
          All pages
        </Link>
        {validSlug && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={create.isPending}
            onClick={() =>
              create.mutate(
                { title, type: 'other', visibility: 'players', slug },
                { onSuccess: () => navigate(`${wikiHome}/${slug}?edit=1`, { replace: true }) },
              )
            }
          >
            {create.isPending ? 'Creating…' : 'Create this page'}
          </button>
        )}
      </div>
      <div className="mx-auto mt-4 max-w-md text-left empty:hidden">
        <ErrorNote error={create.error} />
      </div>
    </div>
  )
}

// --- View ----------------------------------------------------------------------

function PageView({
  page,
  isDm,
  links,
  wikiHome,
  onEdit,
}: {
  page: WikiPageData
  isDm: boolean
  links: WikiLinkOptions
  wikiHome: string
  onEdit: () => void
}) {
  const navigate = useNavigate()
  const remove = useDeletePage(page)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const backlinks = useBacklinks(page.campaign_id, page.id)
  const revisions = useRevisions(page.campaign_id, page.id, historyOpen)
  const attributes = parseAttributes(page.attributes)
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <article>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <TypeBadge type={page.type} />
            {page.visibility === 'dm_only' && <DmOnlyBadge />}
          </div>
          <h2 className="text-4xl font-semibold">{page.title}</h2>
          {page.summary && <p className="mt-2 max-w-2xl text-lg text-muted">{page.summary}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={onEdit}>
            Edit
          </button>
          {isDm && !confirmingDelete && (
            <button type="button" className="btn btn-ghost btn-danger" onClick={() => setConfirmingDelete(true)}>
              Delete
            </button>
          )}
          {isDm && confirmingDelete && (
            <>
              <button type="button" className="btn" onClick={() => setConfirmingDelete(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate(undefined, { onSuccess: () => navigate(wikiHome, { replace: true }) })}
              >
                Delete page for good
              </button>
            </>
          )}
        </div>
      </header>
      <div className="mb-4 empty:hidden">
        <ErrorNote error={remove.error} />
      </div>

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0">
          {isEmptyDoc(page.body) ? (
            <p className="text-muted">
              Nothing written here yet.{' '}
              <button type="button" className="underline" onClick={onEdit}>
                Start writing
              </button>
            </p>
          ) : (
            <RichText value={page.body} links={links} label={page.title} />
          )}

          {isDm && page.secret && !isEmptyDoc(page.secret) && (
            <section
              aria-labelledby="secrets-heading"
              className="mt-8 rounded-lg border border-dashed border-accent bg-surface-2 p-4"
            >
              <h3 id="secrets-heading" className="mb-2 text-sm font-semibold uppercase tracking-wide text-accent">
                DM secrets · never shown to players
              </h3>
              <RichText value={page.secret} links={links} label="DM secrets" />
            </section>
          )}
        </div>

        <aside className="grid content-start gap-6 text-sm">
          <ModelPanel page={page} />

          {(attributes.length > 0 || page.height_cm !== null) && (
            <dl className="card divide-y divide-border">
              {page.height_cm !== null && (
                <div className="px-4 py-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">Height</dt>
                  <dd>{formatHeight(page.height_cm)}</dd>
                </div>
              )}
              {attributes.map((attribute, index) => (
                <div key={index} className="px-4 py-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">{attribute.label}</dt>
                  <dd>{attribute.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <section aria-labelledby="backlinks-heading">
            <h3 id="backlinks-heading" className="mb-1 font-sans text-xs font-medium uppercase tracking-wide text-muted">
              Linked from
            </h3>
            {backlinks.data && backlinks.data.length > 0 ? (
              <ul className="grid gap-1">
                {backlinks.data.map((source) => (
                  <li key={source.slug}>
                    <Link to={`${wikiHome}/${source.slug}`} className="underline">
                      {source.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{backlinks.isPending ? 'Loading…' : 'No other page links here.'}</p>
            )}
          </section>

          <details onToggle={(event) => setHistoryOpen(event.currentTarget.open)}>
            <summary className="cursor-pointer text-muted">
              Last edited {dateFormat.format(new Date(page.updated_at))}
            </summary>
            <ul className="mt-2 grid gap-1 text-muted">
              {revisions.isPending && <li>Loading history…</li>}
              {revisions.data?.map((revision) => (
                <li key={revision.id}>
                  {dateFormat.format(new Date(revision.created_at))}
                  {revision.profiles ? ` · ${revision.profiles.display_name}` : ''}
                </li>
              ))}
            </ul>
          </details>
        </aside>
      </div>
    </article>
  )
}

// --- Edit ----------------------------------------------------------------------

function PageEditor({
  page,
  isDm,
  links,
  onDone,
}: {
  page: WikiPageData
  isDm: boolean
  links: WikiLinkOptions
  onDone: () => void
}) {
  const save = useSavePage(page)
  const [title, setTitle] = useState(page.title)
  const [type, setType] = useState<PageType>(isPageType(page.type) ? page.type : 'other')
  const [summary, setSummary] = useState(page.summary)
  const [visibility, setVisibility] = useState(page.visibility as Visibility)
  const [attributes, setAttributes] = useState<PageAttribute[]>(() => parseAttributes(page.attributes))
  const [height, setHeight] = useState(page.height_cm?.toString() ?? '')
  // The editors own their documents; these only hold the latest value for saving.
  const body = useRef<DocNode>(page.body)
  const secret = useRef<DocNode>(page.secret ?? EMPTY_DOC)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    save.mutate(
      {
        title,
        type,
        summary,
        visibility,
        attributes: attributes
          .map((a) => ({ label: a.label.trim(), value: a.value.trim() }))
          .filter((a) => a.label && a.value),
        heightCm: height ? Number(height) : null,
        body: body.current,
        secret: isDm ? secret.current : undefined,
      },
      { onSuccess: onDone },
    )
  }

  function setAttribute(index: number, patch: Partial<PageAttribute>) {
    setAttributes((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <div>
        <label htmlFor="page-title" className="label">
          Title
        </label>
        <input
          id="page-title"
          className="input font-display text-xl font-semibold"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={160}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-[12rem_12rem_1fr]">
        <div>
          <label htmlFor="page-type" className="label">
            Type
          </label>
          <select id="page-type" className="input" value={type} onChange={(e) => setType(e.target.value as PageType)}>
            {PAGE_TYPES.map((value) => (
              <option key={value} value={value}>
                {PAGE_TYPE_LABELS[value].one}
              </option>
            ))}
          </select>
        </div>
        {isDm && (
          <div>
            <label htmlFor="page-visibility" className="label">
              Who can see it
            </label>
            <select
              id="page-visibility"
              className="input"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as Visibility)}
            >
              <option value="players">Everyone</option>
              <option value="dm_only">DM only</option>
            </select>
          </div>
        )}
        <div className={isDm ? '' : 'sm:col-span-2'}>
          <label htmlFor="page-summary" className="label">
            Summary <span className="font-normal text-muted">(one line, shown in lists)</span>
          </label>
          <input
            id="page-summary"
            className="input"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={300}
          />
        </div>
      </div>

      {isFigureType(type) && (
        <div className="max-w-96">
          <label htmlFor="page-height" className="label">
            Height in cm <span className="font-normal text-muted">(sets the size of the printed miniature)</span>
          </label>
          <input
            id="page-height"
            type="number"
            className="input"
            min={1}
            max={MAX_HEIGHT_CM}
            step={1}
            placeholder="e.g. 175"
            value={height}
            onChange={(e) => setHeight(e.target.value)}
          />
        </div>
      )}

      <div>
        <p className="label" id="page-body-label">
          Content
        </p>
        <RichText value={page.body} links={links} label="Content" onChange={(doc) => (body.current = doc)} />
      </div>

      {isDm && (
        <div>
          <p className="label">
            DM secrets <span className="font-normal text-muted">(stored separately; players can never load this)</span>
          </p>
          <RichText
            value={page.secret ?? EMPTY_DOC}
            links={links}
            label="DM secrets"
            onChange={(doc) => (secret.current = doc)}
          />
        </div>
      )}

      <fieldset>
        <legend className="label">
          Details <span className="font-normal text-muted">(shown in the side box, e.g. Role: Innkeeper)</span>
        </legend>
        <div className="grid gap-2">
          {attributes.map((attribute, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] gap-2">
              <input
                className="input"
                aria-label={`Detail ${index + 1} label`}
                placeholder="Label"
                value={attribute.label}
                onChange={(e) => setAttribute(index, { label: e.target.value })}
              />
              <input
                className="input"
                aria-label={`Detail ${index + 1} value`}
                placeholder="Value"
                value={attribute.value}
                onChange={(e) => setAttribute(index, { value: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-ghost"
                aria-label={`Remove detail ${index + 1}`}
                onClick={() => setAttributes((rows) => rows.filter((_, i) => i !== index))}
              >
                ✕
              </button>
            </div>
          ))}
          <div>
            <button
              type="button"
              className="btn"
              onClick={() => setAttributes((rows) => [...rows, { label: '', value: '' }])}
            >
              Add detail
            </button>
          </div>
        </div>
      </fieldset>

      <ErrorNote error={save.error} />

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-border bg-bg px-4 py-3">
        <button type="button" className="btn" onClick={onDone} disabled={save.isPending}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={save.isPending || !title.trim()}>
          {save.isPending ? 'Saving…' : 'Save page'}
        </button>
      </div>
    </form>
  )
}
