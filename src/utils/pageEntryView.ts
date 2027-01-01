import type { Entry } from '@/types'
import { entryDate } from './entryTime'

/** How a collection shows its entries: short rows, in full, as cards, or only their pictures. */
export const PAGE_ENTRY_VIEWS = ['list', 'full', 'grid', 'gallery'] as const
export type PageEntryView = (typeof PAGE_ENTRY_VIEWS)[number]

/** Groups entries by local day (YYYY-MM-DD) or month (YYYY-MM), keeping their order. */
export function groupEntries(
  entries: Entry[],
  by: 'day' | 'month',
): { key: string; entries: Entry[] }[] {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    const date = entryDate(entry)
    const parts = [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1)]
    if (by === 'day') parts.push(pad(date.getDate()))
    const key = parts.join('-')
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  return [...groups].map(([key, grouped]) => ({ key, entries: grouped }))
}

const pad = (n: number) => String(n).padStart(2, '0')
