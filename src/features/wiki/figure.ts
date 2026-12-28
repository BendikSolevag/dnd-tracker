import type { PageType } from './doc'

/**
 * Every miniature is printed at 1:60, the scale of the battle grid (5 ft = 1 inch).
 * Changing this makes new prints stop matching old ones.
 */
export const PRINT_SCALE = 60

export const MAX_HEIGHT_CM = 10_000

/** Page types that describe someone, and so have a height and a miniature. */
export function isFigureType(type: string): boolean {
  return (['character', 'npc'] satisfies PageType[] as string[]).includes(type)
}

export function printHeightMm(heightCm: number): number {
  return (heightCm * 10) / PRINT_SCALE
}

/** "180 cm (5′11″)" */
export function formatHeight(heightCm: number): string {
  const inches = Math.round(heightCm / 2.54)
  return `${heightCm} cm (${Math.floor(inches / 12)}′${inches % 12}″)`
}

/** Millimetres, with a decimal only when there is one. */
export function formatMm(mm: number): string {
  return `${Number(mm.toFixed(1))} mm`
}
