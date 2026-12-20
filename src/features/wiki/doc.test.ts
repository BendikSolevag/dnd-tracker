import { describe, expect, it } from 'vitest'
import { docToText, isEmptyDoc, linkedSlugs, parseAttributes, EMPTY_DOC, type DocNode } from './doc'

const doc: DocNode = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'The Gilded Eel' }] },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Run by ' },
        { type: 'wikiLink', attrs: { slug: 'mara-voss', label: 'Mara Voss' } },
        { type: 'text', text: ', who owes the ' },
        { type: 'wikiLink', attrs: { slug: 'tide-wardens', label: 'Tide Wardens' } },
        { type: 'text', text: '.' },
      ],
    },
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cheap rooms' }] }] },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Ask for ' },
                { type: 'wikiLink', attrs: { slug: 'mara-voss', label: 'Mara' } },
              ],
            },
          ],
        },
      ],
    },
  ],
}

describe('docToText', () => {
  it('joins blocks with newlines and uses link labels', () => {
    expect(docToText(doc)).toBe(
      'The Gilded Eel\nRun by Mara Voss, who owes the Tide Wardens.\nCheap rooms\nAsk for Mara',
    )
  })

  it('treats missing and empty documents as empty', () => {
    expect(docToText(null)).toBe('')
    expect(isEmptyDoc(EMPTY_DOC)).toBe(true)
    expect(isEmptyDoc(doc)).toBe(false)
  })
})

describe('linkedSlugs', () => {
  it('finds nested links once each', () => {
    expect(linkedSlugs(doc)).toEqual(['mara-voss', 'tide-wardens'])
    expect(linkedSlugs(EMPTY_DOC)).toEqual([])
  })
})

describe('parseAttributes', () => {
  it('keeps well-formed rows and drops the rest', () => {
    expect(parseAttributes([{ label: 'Role', value: 'Innkeeper' }, { label: 1 }, 'x', null])).toEqual([
      { label: 'Role', value: 'Innkeeper' },
    ])
    expect(parseAttributes({ label: 'Role' })).toEqual([])
    expect(parseAttributes(null)).toEqual([])
  })
})
