import { isImageAttachment } from './isImageAttachment'

// Left out: webm and mp4, which are usually videos unless the type says audio
const audioTypes: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
  weba: 'audio/webm',
}

/**
 * The audio type of a file, or null if it isn't audio. Goes by the name when
 * the type doesn't say so: phones, imports and other apps often hand over an
 * MP3 with no type or a general one.
 */
export function audioTypeOf(filename: string, contentType?: string | null): string | null {
  const type = contentType?.trim().toLowerCase() ?? ''
  if (type.startsWith('audio/')) return type
  if (isImageAttachment(filename, type)) return null
  return audioTypes[filename.split('.').pop()?.trim().toLowerCase() ?? ''] ?? null
}

export function isAudioAttachment(filename: string, contentType?: string | null): boolean {
  return audioTypeOf(filename, contentType) !== null
}

/** The file with an audio type, which the browser may need to play it. */
export function asAudioBlob(blob: Blob, filename: string, contentType?: string | null): Blob {
  const type = audioTypeOf(filename, contentType || blob.type)
  return !type || blob.type === type ? blob : new Blob([blob], { type })
}
