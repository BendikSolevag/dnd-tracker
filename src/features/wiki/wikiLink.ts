import { InputRule, Node } from '@tiptap/core'
import { slugify } from '@/lib/slug'
import { WIKI_LINK } from './doc'

export type WikiLinkOptions = {
  /** In-app URL of a wiki page. */
  hrefFor: (slug: string) => string
  /** Whether a page with this slug exists (and is readable). Missing links are styled differently. */
  exists: (slug: string) => boolean
}

/**
 * An inline link to another wiki page, stored as
 * `{ type: "wikiLink", attrs: { slug, label } }`. Typing `[[Page title]]`
 * creates one. The database reads these nodes to build backlinks.
 */
export const WikiLink = Node.create<WikiLinkOptions>({
  name: WIKI_LINK,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { hrefFor: (slug) => `#${slug}`, exists: () => true }
  },

  addAttributes() {
    return { slug: { default: '' }, label: { default: '' } }
  },

  parseHTML() {
    return [
      {
        tag: 'a[data-wiki-link]',
        getAttrs: (element) => ({
          slug: element.getAttribute('data-wiki-link') ?? '',
          label: element.textContent ?? '',
        }),
      },
    ]
  },

  renderHTML({ node }) {
    const slug = String(node.attrs.slug)
    const missing = !this.options.exists(slug)
    return [
      'a',
      {
        'data-wiki-link': slug,
        href: this.options.hrefFor(slug),
        class: missing ? 'wiki-link wiki-link-missing' : 'wiki-link',
        title: missing ? 'This page does not exist yet' : null,
      },
      String(node.attrs.label || slug),
    ]
  },

  renderText({ node }) {
    return String(node.attrs.label || node.attrs.slug)
  },

  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^[\]]+)\]\]$/,
        handler: ({ state, range, match }) => {
          const label = (match[1] ?? '').trim()
          if (!label) return null
          state.tr.replaceWith(range.from, range.to, this.type.create({ slug: slugify(label, 80), label }))
        },
      }),
    ]
  },
})
