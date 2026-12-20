import { z } from 'zod'

/** The subset of a Tiptap/ProseMirror JSON document this app relies on. */
export type DocNode = {
  type: string
  text?: string
  attrs?: Record<string, unknown>
  content?: DocNode[]
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

export const EMPTY_DOC: DocNode = { type: 'doc', content: [{ type: 'paragraph' }] }

export const WIKI_LINK = 'wikiLink'

const INLINE = new Set(['text', WIKI_LINK, 'hardBreak'])

/** Plain text of a document, for search. Blocks are separated by newlines. */
export function docToText(doc: DocNode | null | undefined): string {
  if (!doc) return ''
  const blocks: string[] = []
  let current = ''

  const visit = (node: DocNode) => {
    if (node.type === 'text') current += node.text ?? ''
    else if (node.type === WIKI_LINK) current += String(node.attrs?.label ?? node.attrs?.slug ?? '')
    else if (node.type === 'hardBreak') current += ' '
    else {
      const isLeafBlock = (node.content ?? []).every((child) => INLINE.has(child.type))
      node.content?.forEach(visit)
      if (isLeafBlock && node.type !== 'doc') {
        if (current.trim()) blocks.push(current.trim())
        current = ''
      }
    }
  }
  visit(doc)
  if (current.trim()) blocks.push(current.trim())
  return blocks.join('\n')
}

export function isEmptyDoc(doc: DocNode | null | undefined): boolean {
  return docToText(doc) === ''
}

/** Slugs of every wiki link in a document, without duplicates. */
export function linkedSlugs(doc: DocNode | null | undefined): string[] {
  const slugs = new Set<string>()
  const visit = (node: DocNode) => {
    if (node.type === WIKI_LINK && typeof node.attrs?.slug === 'string') slugs.add(node.attrs.slug)
    node.content?.forEach(visit)
  }
  if (doc) visit(doc)
  return [...slugs]
}

// --- Infobox attributes ------------------------------------------------------

const attributeSchema = z.object({ label: z.string(), value: z.string() })
export type PageAttribute = z.infer<typeof attributeSchema>

/** Reads the `attributes` column defensively; anything malformed is dropped. */
export function parseAttributes(raw: unknown): PageAttribute[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    const parsed = attributeSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

// --- Page types ----------------------------------------------------------------

export const PAGE_TYPES = ['location', 'npc', 'character', 'faction', 'item', 'lore', 'session', 'other'] as const
export type PageType = (typeof PAGE_TYPES)[number]

export const PAGE_TYPE_LABELS: Record<PageType, { one: string; many: string }> = {
  location: { one: 'Location', many: 'Locations' },
  npc: { one: 'NPC', many: 'NPCs' },
  character: { one: 'Character', many: 'Characters' },
  faction: { one: 'Faction', many: 'Factions' },
  item: { one: 'Item', many: 'Items' },
  lore: { one: 'Lore', many: 'Lore' },
  session: { one: 'Session log', many: 'Session logs' },
  other: { one: 'Other', many: 'Other' },
}

export function isPageType(value: string): value is PageType {
  return (PAGE_TYPES as readonly string[]).includes(value)
}
