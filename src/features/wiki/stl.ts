const HEADER_BYTES = 80
const TRIANGLE_BYTES = 50

/** How much of a file `looksLikeStl` needs to see. */
export const STL_SNIFF_BYTES = 1024

/** Cheap check of the start of a file, before uploading it. */
export function looksLikeStl(start: ArrayBuffer, fileSize: number): boolean {
  if (start.byteLength >= HEADER_BYTES + 4) {
    const triangles = new DataView(start).getUint32(HEADER_BYTES, true)
    if (triangles > 0 && fileSize >= HEADER_BYTES + 4 + triangles * TRIANGLE_BYTES) return true
  }
  const text = new TextDecoder().decode(start).trimStart().toLowerCase()
  return text.startsWith('solid') && text.includes('facet')
}

/**
 * A binary STL of the given triangles (nine coordinates each, Z up), scaled evenly
 * to be `heightMm` tall, centred, and standing on z = 0.
 */
export function buildScaledStl(positions: ArrayLike<number>, heightMm: number): ArrayBuffer {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) {
    const axis = i % 3
    min[axis] = Math.min(min[axis]!, positions[i]!)
    max[axis] = Math.max(max[axis]!, positions[i]!)
  }
  const height = max[2]! - min[2]!
  if (!(height > 0) || !Number.isFinite(height)) throw new Error('This model has no height, so it cannot be scaled.')

  const scale = heightMm / height
  const origin = [(min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2, min[2]!]
  const triangles = Math.floor(positions.length / 9)
  const buffer = new ArrayBuffer(HEADER_BYTES + 4 + triangles * TRIANGLE_BYTES)
  const view = new DataView(buffer)
  view.setUint32(HEADER_BYTES, triangles, true)
  for (let t = 0; t < triangles; t++) {
    // The normal stays zero: slicers derive it from the order of the corners.
    const offset = HEADER_BYTES + 4 + t * TRIANGLE_BYTES + 12
    for (let i = 0; i < 9; i++) {
      view.setFloat32(offset + i * 4, (positions[t * 9 + i]! - origin[i % 3]!) * scale, true)
    }
  }
  return buffer
}
