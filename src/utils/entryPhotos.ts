import type { Entry, PhotoFocus, PhotoView } from '@/types'
import { isImageAttachment } from './isImageAttachment'

export interface EntryPhoto {
  entry: Entry
  /** Of the attachment */
  name: string
}

/** The pictures of an entry: the main one first, then the others in their order. */
export function entryPhotos(entry: Entry): EntryPhoto[] {
  const main = entry.photoView?.main
  return Object.entries(entry._attachments ?? {})
    .filter(([name, meta]) => isImageAttachment(name, meta.content_type))
    .map(([name]) => ({ entry, name }))
    .sort((a, b) => +(b.name === main) - +(a.name === main))
}

/** `view` after a change to one picture, or undefined if nothing is chosen any more. */
export function changePhotoView(
  view: PhotoView | undefined,
  name: string,
  change: { main?: boolean; focus?: PhotoFocus | null },
): PhotoView | undefined {
  let main = view?.main
  if (change.main) main = name
  else if (change.main === false && main === name) main = undefined
  const focus = { ...view?.focus }
  if (change.focus) focus[name] = change.focus
  else if (change.focus === null) delete focus[name]
  const hasFocus = Object.keys(focus).length > 0
  if (!main && !hasFocus) return undefined
  return { ...(main && { main }), ...(hasFocus && { focus }) }
}
