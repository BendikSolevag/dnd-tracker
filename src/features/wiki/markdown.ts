import { slugify } from '../../lib/slug.ts'
import { WIKI_LINK, type DocNode } from './doc.ts'

// Converts the Markdown used in the lore/ directory into the Tiptap document
// the wiki stores. Deliberately small: it supports what the wiki editor can
// show (paragraphs, ## and ### headings, lists, quotes, bold, italic) plus
// Obsidian-style [[links]].
//
// Relative imports with .ts extensions on purpose: this file is also run
// directly by Node from scripts/lore.ts.

export type LinkResolver = (target: string) => string

/** Default resolver: the link target is a page title. */
export const slugResolver: LinkResolver = (target) => slugify(target, 80)

const INLINE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]|\*\*(.+?)\*\*|\*(.+?)\*/g

function text(value: string, mark?: 'bold' | 'italic'): DocNode {
  return mark ? { type: 'text', text: value, marks: [{ type: mark }] } : { type: 'text', text: value }
}

export function parseInline(source: string, resolve: LinkResolver = slugResolver): DocNode[] {
  const nodes: DocNode[] = []
  let last = 0
  for (const match of source.matchAll(INLINE)) {
    if (match.index > last) nodes.push(text(source.slice(last, match.index)))
    const [, target, label, bold, italic] = match
    if (target !== undefined) {
      const name = target.trim()
      nodes.push({ type: WIKI_LINK, attrs: { slug: resolve(name), label: (label ?? name).trim() } })
    } else if (bold !== undefined) nodes.push(text(bold, 'bold'))
    else if (italic !== undefined) nodes.push(text(italic, 'italic'))
    last = match.index + match[0].length
  }
  if (last < source.length) nodes.push(text(source.slice(last)))
  return nodes
}

const BULLET = /^[-*]\s+(.*)$/
const ORDERED = /^\d+[.)]\s+(.*)$/
const HEADING = /^(#{1,6})\s+(.*)$/
const QUOTE = /^>\s?(.*)$/

function paragraph(source: string, resolve: LinkResolver): DocNode {
  const content = parseInline(source, resolve)
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' }
}

export function markdownToDoc(markdown: string, resolve: LinkResolver = slugResolver): DocNode {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: DocNode[] = []
  let i = 0

  const collect = (pattern: RegExp): string[] => {
    const items: string[] = []
    while (i < lines.length) {
      const match = pattern.exec(lines[i]!.trim())
      if (!match) break
      items.push(match[1] ?? '')
      i++
    }
    return items
  }

  while (i < lines.length) {
    const line = lines[i]!.trim()
    if (line === '') {
      i++
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      // The wiki has two heading levels; # and ## both become the larger one.
      const level = heading[1]!.length <= 2 ? 2 : 3
      blocks.push({ type: 'heading', attrs: { level }, content: parseInline(heading[2]!, resolve) })
      i++
      continue
    }

    if (BULLET.test(line) || ORDERED.test(line)) {
      const ordered = !BULLET.test(line)
      const items = collect(ordered ? ORDERED : BULLET)
      blocks.push({
        type: ordered ? 'orderedList' : 'bulletList',
        content: items.map((item) => ({ type: 'listItem', content: [paragraph(item, resolve)] })),
      })
      continue
    }

    if (QUOTE.test(line)) {
      const quoted = collect(QUOTE).join(' ').trim()
      blocks.push({ type: 'blockquote', content: [paragraph(quoted, resolve)] })
      continue
    }

    // A paragraph runs until a blank line or the start of another block.
    const parts: string[] = []
    while (i < lines.length) {
      const next = lines[i]!.trim()
      if (next === '' || HEADING.test(next) || BULLET.test(next) || ORDERED.test(next) || QUOTE.test(next)) break
      parts.push(next)
      i++
    }
    blocks.push(paragraph(parts.join(' '), resolve))
  }

  return { type: 'doc', content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }] }
}

/** Every [[link]] target in a Markdown source, as written (before resolving). */
export function wikiLinkTargets(markdown: string): string[] {
  const targets = new Set<string>()
  for (const match of markdown.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]+)?\]\]/g)) {
    targets.add(match[1]!.trim())
  }
  return [...targets]
}

/**
 * Splits a page into its public body and DM secret. The secret is everything
 * under a top-level `# DM secrets` heading.
 */
export function splitSecret(markdown: string): { body: string; secret: string | null } {
  const match = /^#\s+DM secrets?\s*$/im.exec(markdown)
  if (!match) return { body: markdown.trim(), secret: null }
  const secret = markdown.slice(match.index + match[0].length).trim()
  return { body: markdown.slice(0, match.index).trim(), secret: secret || null }
}
