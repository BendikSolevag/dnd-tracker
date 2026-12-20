import { describe, expect, it } from 'vitest'
import { randomSuffix, slugify } from './slug'

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

describe('slugify', () => {
  it('lower-cases and hyphenates', () => {
    expect(slugify('Curse of the Crimson Throne')).toBe('curse-of-the-crimson-throne')
  })

  it('strips diacritics and maps Nordic letters', () => {
    expect(slugify('Sjøen & Ærens Høst')).toBe('sjoen-aerens-host')
    expect(slugify('Château d’Été')).toBe('chateau-d-ete')
  })

  it('trims separators at both ends, also after truncating', () => {
    expect(slugify('  --Hello, world!--  ')).toBe('hello-world')
    expect(slugify('abcde fghij', 6)).toBe('abcde')
  })

  it('falls back when nothing usable remains', () => {
    expect(slugify('!!!')).toBe('campaign')
    expect(slugify('龍')).toBe('campaign')
  })

  it('always satisfies the database constraint', () => {
    for (const name of ['A', 'a--b', '9 Lives', 'Ünïcödé Mix 42', ' - ']) {
      expect(slugify(name)).toMatch(SLUG_PATTERN)
    }
  })
})

describe('randomSuffix', () => {
  it('returns slug-safe characters of the requested length', () => {
    expect(randomSuffix(6)).toMatch(/^[a-z0-9]{6}$/)
  })
})
