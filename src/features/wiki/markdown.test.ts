import { describe, expect, it } from 'vitest'
import { docToText, linkedSlugs } from './doc'
import { markdownToDoc, parseInline, splitSecret, wikiLinkTargets } from './markdown'

describe('parseInline', () => {
  it('turns Obsidian links into wiki link nodes', () => {
    expect(parseInline('Ask [[Mara Voss]] at [[The Gilded Eel|the Eel]].')).toEqual([
      { type: 'text', text: 'Ask ' },
      { type: 'wikiLink', attrs: { slug: 'mara-voss', label: 'Mara Voss' } },
      { type: 'text', text: ' at ' },
      { type: 'wikiLink', attrs: { slug: 'the-gilded-eel', label: 'the Eel' } },
      { type: 'text', text: '.' },
    ])
  })

  it('drops heading anchors and uses the resolver for the slug', () => {
    const resolve = (target: string) => `resolved-${target.length}`
    expect(parseInline('[[Harrowmere#Districts]]', resolve)).toEqual([
      { type: 'wikiLink', attrs: { slug: 'resolved-10', label: 'Harrowmere' } },
    ])
  })

  it('supports bold and italic', () => {
    expect(parseInline('A **bold** and *quiet* word')).toEqual([
      { type: 'text', text: 'A ' },
      { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
      { type: 'text', text: ' and ' },
      { type: 'text', text: 'quiet', marks: [{ type: 'italic' }] },
      { type: 'text', text: ' word' },
    ])
  })
})

describe('markdownToDoc', () => {
  const doc = markdownToDoc(
    [
      'First paragraph,',
      'continued on the next line.',
      '',
      '## Districts',
      '- The Quays and [[The Gilded Eel]]',
      '- [[The Drowned Quarter]]',
      '',
      '### Steps',
      '1. Arrive',
      '2. Ask around',
      '',
      '> Never after the fog bell.',
    ].join('\r\n'),
  )

  it('builds the block structure the wiki editor uses', () => {
    expect(doc.content!.map((block) => block.type)).toEqual([
      'paragraph',
      'heading',
      'bulletList',
      'heading',
      'orderedList',
      'blockquote',
    ])
    expect(doc.content![0]!.content).toEqual([{ type: 'text', text: 'First paragraph, continued on the next line.' }])
    expect(doc.content![1]!.attrs).toEqual({ level: 2 })
    expect(doc.content![3]!.attrs).toEqual({ level: 3 })
    expect(doc.content![2]!.content).toHaveLength(2)
    expect(doc.content![2]!.content![0]).toEqual({
      type: 'listItem',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'The Quays and ' },
            { type: 'wikiLink', attrs: { slug: 'the-gilded-eel', label: 'The Gilded Eel' } },
          ],
        },
      ],
    })
  })

  it('round-trips to searchable text and link slugs', () => {
    expect(docToText(doc)).toBe(
      'First paragraph, continued on the next line.\nDistricts\nThe Quays and The Gilded Eel\nThe Drowned Quarter\nSteps\nArrive\nAsk around\nNever after the fog bell.',
    )
    expect(linkedSlugs(doc)).toEqual(['the-gilded-eel', 'the-drowned-quarter'])
  })

  it('gives an empty document for empty input', () => {
    expect(markdownToDoc('  \n\n')).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })
})

describe('splitSecret', () => {
  it('separates everything under "# DM secrets"', () => {
    expect(splitSecret('Public text.\n\n## A heading\n\n# DM secrets\n\nHidden [[The Lamplighter]].\n')).toEqual({
      body: 'Public text.\n\n## A heading',
      secret: 'Hidden [[The Lamplighter]].',
    })
  })

  it('returns no secret when the heading is absent or empty', () => {
    expect(splitSecret('Just text.\n\n## DM secrets are fun')).toEqual({
      body: 'Just text.\n\n## DM secrets are fun',
      secret: null,
    })
    expect(splitSecret('Text\n\n# DM secrets\n\n').secret).toBeNull()
  })
})

describe('wikiLinkTargets', () => {
  it('lists each target once, as written', () => {
    expect(wikiLinkTargets('[[A]] and [[B|bee]] and [[A#part]] again')).toEqual(['A', 'B'])
  })
})
