import type { EntryLocation } from '@/types'
import type { PageKind } from '@/types/page'
import { rememberSample, type Samples } from '@/composables/useFirstUseNotice'
import db from '@/services/db'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { journeyTag } from '@/utils/tagConvention'

const FOLDER = '/demo/'

interface DemoCollection {
  /** Names it in `partOf` and in the entries' `collections` */
  key: string
  kind: PageKind
  title: string
  content?: string
  /** A journey has a `destination` instead, as its tag depends on today's date */
  tag?: string
  destination?: string
  photo: string
  partOf?: string
}

interface DemoEntry {
  /** Before today; an entry has one of the two */
  daysAgo?: number
  /** On today's date, for “On this day” and the life view */
  yearsAgo?: number
  /** HH:MM */
  time: string
  title: string
  content: string
  photo?: string
  collections: string[]
  favorite?: boolean
  milestone?: boolean
  location?: EntryLocation
}

export interface DemoDiary {
  /** Those that others are part of come first */
  collections: DemoCollection[]
  entries: DemoEntry[]
}

function dateOf(entry: DemoEntry, now: Date): Date {
  const [hours, minutes] = entry.time.split(':').map(Number)
  const { daysAgo = 0, yearsAgo = 0 } = entry
  return new Date(
    now.getFullYear() - yearsAgo,
    now.getMonth(),
    now.getDate() - daysAgo,
    hours,
    minutes,
  )
}

async function fetchPhoto(name: string): Promise<File> {
  const res = await fetch(FOLDER + name)
  if (!res.ok) throw new Error(`Failed to load ${name}: ${res.status}`)
  return new File([await res.blob()], name, { type: 'image/jpeg' })
}

/** Changes with the entry's text, tags and files, but not when it is encrypted */
async function entryMark(id: string): Promise<number> {
  return (await db.getEntry(id)).modifiedAt ?? 0
}

/** Fills the diary with a few sample entries of the last days, and their collections. */
export async function addDemoDiary(language: string, now = new Date()): Promise<void> {
  const res = await fetch(`${FOLDER}diary.json`)
  if (!res.ok) throw new Error(`Failed to load the sample entries: ${res.status}`)
  const diaries: Record<string, DemoDiary> = await res.json()
  const { collections, entries } = diaries[language] ?? diaries.en

  // Everything is loaded before anything is written, so that a lost
  // connection doesn't leave half a sample diary
  const names = [...new Set([...collections, ...entries].flatMap(({ photo }) => photo ?? []))]
  const photos = new Map(
    await Promise.all(names.map(async (name) => [name, await fetchPhoto(name)] as const)),
  )

  const tags = new Map<string, string>()
  for (const { key, tag, destination } of collections) {
    const start = entries
      .filter((entry) => entry.collections.includes(key))
      .map((entry) => dateOf(entry, now))
      .sort((a, b) => a.getTime() - b.getTime())[0]
    tags.set(key, tag ?? journeyTag(destination!, start.getFullYear(), start.getMonth() + 1))
  }

  const pagesStore = usePagesStore()
  await pagesStore.ensureLoaded()
  const pageIds = new Map<string, string>()
  for (const { key, kind, title, content = '', photo, partOf } of collections) {
    // One that is left from an attempt that failed is used again
    const known = pagesStore.byTag.get(tags.get(key)!)
    const page = known ?? (await pagesStore.create({
      kind,
      title,
      content,
      tag: tags.get(key),
      ...(partOf && { partOf: [pageIds.get(partOf)!] }),
    }))
    pageIds.set(key, page._id)
    const { _rev } = await pagesStore.setCover(page._id, photos.get(photo)!)
    rememberSample(page._id, _rev)
  }

  const entriesStore = useEntriesStore()
  for (const { title, content, favorite, milestone, location, ...entry } of entries) {
    const { _id } = await entriesStore.addEntry({
      title,
      content,
      favorite,
      milestone,
      location,
      timestamp: dateOf({ title, content, ...entry }, now).getTime(),
      tags: entry.collections.map((key) => tags.get(key)!),
    })
    rememberSample(_id)
    if (entry.photo) await entriesStore.uploadEntryImage(_id, photos.get(entry.photo)!)
    rememberSample(_id, await entryMark(_id))
  }
}

/** Whether the user edited one of the samples that are still there. */
export async function hasChangedSamples(samples: Samples): Promise<boolean> {
  const pagesStore = usePagesStore()
  await pagesStore.ensureLoaded()
  const pages = Object.keys(samples).flatMap((id) => pagesStore.byId.get(id) ?? [])
  if (pages.some(({ _id, _rev }) => _rev !== samples[_id])) return true
  const entries = await db.getEntriesByIds(
    Object.keys(samples).filter((id) => !pagesStore.byId.has(id)),
  )
  return entries.some(({ _id, modifiedAt = 0 }) => modifiedAt !== samples[_id])
}

/**
 * Deletes the samples, except collections that are still used, and those that
 * were edited unless `changedToo`.
 */
export async function removeDemoDiary(samples: Samples, changedToo = false): Promise<void> {
  const entriesStore = useEntriesStore()
  const pagesStore = usePagesStore()
  await pagesStore.ensureLoaded()
  const isPage = (id: string) => pagesStore.byId.has(id)

  // Those that are gone already are left out
  const unwanted = (await db.getEntriesByIds(Object.keys(samples).filter((id) => !isPage(id))))
    .filter(({ _id, modifiedAt = 0 }) => changedToo || modifiedAt === samples[_id])
    .map(({ _id, _rev }) => ({ id: _id, rev: _rev! }))
  const kept = await db.deleteEntryRevisions(unwanted)
  entriesStore._replaceEntries(
    [],
    unwanted.map(({ id }) => id).filter((id) => !kept.includes(id)),
  )
  // Those that others are part of were added first
  for (const [id, mark] of Object.entries(samples).reverse()) {
    const page = pagesStore.byId.get(id)
    if (!page || (page._rev !== mark && !changedToo)) continue
    if (pagesStore.pages.some((p) => p.partOf?.includes(id))) continue
    if (page.tag && (await pagesStore.entriesByTag([page.tag])).size) continue
    await pagesStore.remove(id)
  }
}
