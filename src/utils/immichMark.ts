/**
 * A JPEG comment that says which picture on the Immich server a stored copy
 * was made from. It is part of the file, so it is encrypted, synced, backed up
 * and moved between entries along with the picture.
 */
const PREFIX = 'immich:'

const COMMENT = 0xfe
const START_OF_SCAN = 0xda

export async function addImmichId(jpeg: Blob, id: string): Promise<Blob> {
  const [a, b] = new Uint8Array(await jpeg.slice(0, 2).arrayBuffer())
  if (a !== 0xff || b !== 0xd8) return jpeg
  const text = new TextEncoder().encode(PREFIX + id)
  const length = text.length + 2
  const comment = new Uint8Array([0xff, COMMENT, length >> 8, length & 0xff, ...text])
  return new Blob([jpeg.slice(0, 2), comment, jpeg.slice(2)], { type: jpeg.type })
}

/** The id of the picture in Immich, or null if it isn't from there. */
export async function readImmichId(image: Blob): Promise<string | null> {
  // The segments in front of the picture itself, at most 64 KB each
  const bytes = new Uint8Array(await image.slice(0, 256 * 1024).arrayBuffer())
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let at = 2
  while (at + 4 <= bytes.length && bytes[at] === 0xff && bytes[at + 1] !== START_OF_SCAN) {
    const end = at + 2 + ((bytes[at + 2]! << 8) | bytes[at + 3]!)
    if (bytes[at + 1] === COMMENT) {
      const text = new TextDecoder().decode(bytes.subarray(at + 4, end))
      // Synced pictures can come from an untrusted server, and this goes into a link
      if (text.startsWith(PREFIX)) return /^[\w-]+$/.exec(text.slice(PREFIX.length))?.[0] ?? null
    }
    at = end
  }
  return null
}
