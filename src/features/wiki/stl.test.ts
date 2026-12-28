import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { describe, expect, it } from 'vitest'
import { formatHeight, printHeightMm } from './figure'
import { buildScaledStl, looksLikeStl } from './stl'

// Two triangles spanning x 10..14, y 0..2, z 5..9.
const positions = [10, 0, 5, 14, 0, 5, 10, 2, 9, 14, 0, 5, 14, 2, 9, 10, 2, 9]

function bounds(stl: ArrayBuffer) {
  const geometry = new STLLoader().parse(stl)
  geometry.computeBoundingBox()
  return geometry.boundingBox!
}

describe('buildScaledStl', () => {
  it('scales evenly to the height, centred and standing on the bed', () => {
    const { min, max } = bounds(buildScaledStl(positions, 30))
    expect(min.toArray()).toEqual([-15, -7.5, 0])
    expect(max.toArray()).toEqual([15, 7.5, 30])
  })

  it('gives the same size whatever units the source used', () => {
    const inMetres = positions.map((v) => v / 1000)
    expect(bounds(buildScaledStl(inMetres, 30)).max.z).toBeCloseTo(30, 4)
  })

  it('refuses a flat model', () => {
    expect(() => buildScaledStl([0, 0, 1, 1, 0, 1, 0, 1, 1], 30)).toThrow(/no height/)
  })
})

describe('looksLikeStl', () => {
  const text = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer

  it('accepts binary and text files', () => {
    const binary = buildScaledStl(positions, 30)
    expect(looksLikeStl(binary, binary.byteLength)).toBe(true)
    expect(looksLikeStl(text('solid mara\n  facet normal 0 0 1\n'), 500)).toBe(true)
  })

  it('refuses truncated files and other formats', () => {
    const binary = buildScaledStl(positions, 30)
    expect(looksLikeStl(binary, binary.byteLength - 1)).toBe(false)
    expect(looksLikeStl(text('v 0 0 0\n'.repeat(50)), 400)).toBe(false)
    expect(looksLikeStl(new ArrayBuffer(0), 0)).toBe(false)
  })
})

describe('figure sizes', () => {
  it('prints at grid scale', () => {
    expect(printHeightMm(180)).toBe(30)
    // 5 ft is one inch.
    expect(printHeightMm(152.4)).toBeCloseTo(25.4)
  })

  it('shows feet and inches without ever saying 12 inches', () => {
    expect(formatHeight(180)).toBe('180 cm (5′11″)')
    expect(formatHeight(182)).toBe('182 cm (6′0″)')
  })
})
