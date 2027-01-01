import type { Entry } from '@/types'
import { entryDate } from './entryTime'

/** Names an entry where only a picture or a tick stands for it: its day, and its title if any. */
export function entryLabel(entry: Entry, locale: string): string {
  const date = entryDate(entry).toLocaleDateString(locale, { dateStyle: 'long' })
  return entry.title ? `${date}, ${entry.title}` : date
}
