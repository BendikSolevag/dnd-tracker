import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUser } from '@/app/auth'
import type { Json } from '@/lib/database.types'
import { randomSuffix, slugify } from '@/lib/slug'
import { supabase } from '@/lib/supabase'
import { removeModelFile } from './modelApi'
import { docToText, isEmptyDoc, type DocNode, type PageAttribute, type PageType } from './doc'

export type Visibility = 'players' | 'dm_only'

const UNIQUE_VIOLATION = '23505'

const keys = {
  all: (campaignId: string) => ['wiki', campaignId] as const,
  list: (campaignId: string) => ['wiki', campaignId, 'list'] as const,
  search: (campaignId: string, query: string) => ['wiki', campaignId, 'search', query] as const,
  page: (campaignId: string, slug: string) => ['wiki', campaignId, 'page', slug] as const,
  backlinks: (campaignId: string, pageId: string) => ['wiki', campaignId, 'backlinks', pageId] as const,
  revisions: (campaignId: string, pageId: string) => ['wiki', campaignId, 'revisions', pageId] as const,
}

/** Every page the user may read, without bodies. Small enough to load whole. */
export function useWikiPages(campaignId: string) {
  return useQuery({
    queryKey: keys.list(campaignId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wiki_pages')
        .select('id, slug, title, type, summary, visibility, updated_at')
        .eq('campaign_id', campaignId)
        .order('title')
      if (error) throw error
      return data
    },
  })
}

export type WikiPageListItem = NonNullable<ReturnType<typeof useWikiPages>['data']>[number]

/** Ids of pages whose title, summary or body match, best first. RLS applies. */
export function useWikiSearch(campaignId: string, query: string) {
  const trimmed = query.trim()
  return useQuery({
    queryKey: keys.search(campaignId, trimmed),
    enabled: trimmed.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wiki_pages')
        .select('id')
        .eq('campaign_id', campaignId)
        .textSearch('search', trimmed, { type: 'websearch', config: 'simple' })
        .limit(50)
      if (error) throw error
      return data.map((row) => row.id)
    },
  })
}

async function fetchPage(campaignId: string, slug: string) {
  const { data, error } = await supabase
    .from('wiki_pages')
    .select(
      'id, campaign_id, slug, title, type, body, summary, attributes, visibility, height_cm, updated_at, wiki_page_secrets(body)',
    )
    .eq('campaign_id', campaignId)
    .eq('slug', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const { wiki_page_secrets, ...page } = data
  // One-to-one, but tolerate either embedding shape.
  const secret = Array.isArray(wiki_page_secrets) ? wiki_page_secrets[0] : wiki_page_secrets
  return {
    ...page,
    body: page.body as unknown as DocNode,
    secret: (secret?.body ?? null) as unknown as DocNode | null,
  }
}

export type WikiPage = NonNullable<Awaited<ReturnType<typeof fetchPage>>>

/** Null when the page does not exist or is hidden from the user. */
export function useWikiPage(campaignId: string, slug: string) {
  return useQuery({ queryKey: keys.page(campaignId, slug), queryFn: () => fetchPage(campaignId, slug) })
}

export function useBacklinks(campaignId: string, pageId: string) {
  return useQuery({
    queryKey: keys.backlinks(campaignId, pageId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wiki_links')
        .select('from_page:wiki_pages!wiki_links_from_page_id_fkey(slug, title, type)')
        .eq('to_page_id', pageId)
      if (error) throw error
      return data
        .map((row) => row.from_page)
        .filter((page) => page !== null)
        .sort((a, b) => a.title.localeCompare(b.title))
    },
  })
}

export function useRevisions(campaignId: string, pageId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.revisions(campaignId, pageId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wiki_revisions')
        .select('id, created_at, profiles(display_name)')
        .eq('page_id', pageId)
        .order('created_at', { ascending: false })
        .limit(30)
      if (error) throw error
      return data
    },
  })
}

export function useCreatePage(campaignId: string) {
  const queryClient = useQueryClient()
  const user = useUser()
  return useMutation({
    mutationFn: async (input: {
      title: string
      type: PageType
      visibility: Visibility
      /** Use exactly this slug (when creating the target of an existing link). */
      slug?: string
    }) => {
      const title = input.title.trim()
      const base = input.slug ?? slugify(title, 70)
      for (let attempt = 0; ; attempt++) {
        const slug = attempt === 0 ? base : `${base}-${randomSuffix()}`
        const { data, error } = await supabase
          .from('wiki_pages')
          .insert({
            campaign_id: campaignId,
            slug,
            title,
            type: input.type,
            visibility: input.visibility,
            created_by: user.id,
          })
          .select('slug')
          .single()
        if (!error) return data
        if (error.code !== UNIQUE_VIOLATION || input.slug || attempt >= 3) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(campaignId) }),
  })
}

export type PageDraft = {
  title: string
  type: PageType
  summary: string
  visibility: Visibility
  attributes: PageAttribute[]
  heightCm: number | null
  body: DocNode
  /** Undefined leaves the secret alone (players never send one). */
  secret?: DocNode
}

export function useSavePage(page: { id: string; campaign_id: string }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (draft: PageDraft) => {
      const { data, error } = await supabase
        .from('wiki_pages')
        .update({
          title: draft.title.trim(),
          type: draft.type,
          summary: draft.summary.trim(),
          visibility: draft.visibility,
          attributes: draft.attributes as unknown as NonNullable<Json>,
          height_cm: draft.heightCm,
          body: draft.body as unknown as NonNullable<Json>,
          body_text: docToText(draft.body),
        })
        .eq('id', page.id)
        .select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('The page could not be saved. You may no longer have access to it.')

      if (draft.secret === undefined) return

      if (isEmptyDoc(draft.secret)) {
        const { error } = await supabase.from('wiki_page_secrets').delete().eq('page_id', page.id)
        if (error) throw error
        return
      }
      // Not an upsert: page_id is insert-only, and an upsert would try to update it.
      const body = draft.secret as unknown as NonNullable<Json>
      const updated = await supabase.from('wiki_page_secrets').update({ body }).eq('page_id', page.id).select('id')
      if (updated.error) throw updated.error
      if (updated.data.length === 0) {
        const { error } = await supabase.from('wiki_page_secrets').insert({ page_id: page.id, body })
        if (error) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(page.campaign_id) }),
  })
}

export function useDeletePage(page: { id: string; campaign_id: string }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      // The model's row goes with the page, but its file has to be removed separately.
      const model = await supabase.from('wiki_page_models').select('storage_path').eq('page_id', page.id).maybeSingle()
      const { data, error } = await supabase.from('wiki_pages').delete().eq('id', page.id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('Only the DM can delete pages.')
      if (model.data) await removeModelFile(model.data.storage_path)
    },
    // Not awaited: the refetch finds no page and unmounts the caller, which would
    // cancel its own onSuccess (the navigation away) if that had to wait for this.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.all(page.campaign_id) })
    },
  })
}
