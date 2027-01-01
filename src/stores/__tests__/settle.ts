import db from '@/services/db'
import type { useEntriesStore } from '../entries'

/**
 * Lets the entries store's background work (index fill, tag reloads) finish
 * before a test destroys the database: destroying it under a running index
 * query can hang PouchDB's in-memory adapter.
 */
export async function settle(entries?: ReturnType<typeof useEntriesStore>): Promise<void> {
  if (entries) entries.currentFillId++
  await new Promise((r) => setTimeout(r, 250))
  await db.getAllTags().catch(() => {})
  await db.getEntryIndex().catch(() => {})
  await db.getAllDates().catch(() => {})
  await new Promise((r) => setTimeout(r, 50))
}
