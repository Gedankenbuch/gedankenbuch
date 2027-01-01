import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import db from '@/services/db'
import type { Entry } from '@/types'
import {
  foldText,
  highlight,
  htmlToSearchText,
  parseQuery,
  snippet,
  type TextSegment,
} from '@/utils/textSearch'
import { calculateWordCount } from '@/utils/calculateWordCount'
import { isAudioAttachment } from '@/utils/audioAttachment'
import { isImageAttachment } from '@/utils/isImageAttachment'
import { entryTime, momentOf, newestFirst, type EntryMoment } from '@/utils/entryTime'
import { decryptEntry, toIndexItem, useEntriesStore } from './entries'
import { useLockStore } from './lock'
import { usePagesStore } from './pages'

/** Searchable copy of one entry, decrypted. Only ever kept in memory. */
interface SearchRecord extends EntryMoment {
  id: string
  rev: string
  favorite: boolean
  restricted: boolean
  tags: string[]
  title: string
  text: string
  /** Address or name of the entry's location */
  place: string
  /** Titles of its recordings and pictures */
  files: string[]
  words: number
  hasPicture: boolean
  hasAudio: boolean
  milestone: boolean
  shortOk: boolean
  folded: { title: string; text: string; tags: string[]; place: string; files: string[] }
}

export interface SearchResult {
  id: string
  /** As `entryTime` */
  timestamp: number
  title: TextSegment[]
  snippet: TextSegment[]
  /** Restricted and not unlocked: only the title was searched */
  locked: boolean
  /** Also while it is unlocked */
  restricted: boolean
}

/** A result with what the list of short entries tells about it. */
export interface SearchMatch extends SearchResult {
  words: number
  hasPicture: boolean
  hasAudio: boolean
}

const BATCH_SIZE = 100

/** Entries with at most this many words count as having little or no text. */
export const SHORT_MAX_WORDS = 10

function toRecord(entry: Entry): SearchRecord {
  const title = entry.title ?? ''
  const text = htmlToSearchText(entry.content)
  const tags = (entry.tags ?? []).filter((t) => t !== '')
  const place = [entry.location?.name, entry.location?.address].filter(Boolean).join(', ')
  const files = Object.entries(entry._attachments ?? {})
  const titles = files.flatMap(([name]) => entry.attachmentTitles?.[name] ?? [])
  return {
    id: entry._id,
    rev: entry._rev ?? '',
    ...momentOf(entry),
    favorite: !!entry.favorite,
    restricted: !!entry.restricted,
    tags,
    title,
    text,
    place,
    files: titles,
    // Not the stored count, which imported entries may lack
    words: calculateWordCount(text),
    hasPicture: files.some(([name, file]) => isImageAttachment(name, file.content_type)),
    hasAudio: files.some(([name, file]) => isAudioAttachment(name, file.content_type)),
    milestone: !!entry.milestone,
    shortOk: !!entry.shortOk,
    folded: {
      title: foldText(title),
      text: foldText(text),
      tags: tags.map(foldText),
      place: foldText(place),
      files: titles.map(foldText),
    },
  }
}

function contains(
  { folded, tags }: SearchRecord,
  term: string,
  isTagHidden: (tag: string) => boolean,
): boolean {
  return (
    folded.title.includes(term) ||
    folded.text.includes(term) ||
    folded.place.includes(term) ||
    folded.tags.some((tag, i) => tag.includes(term) && !isTagHidden(tags[i])) ||
    folded.files.some((title) => title.includes(term))
  )
}

/**
 * Full-text search over the diary.
 *
 * Encrypted entries can't be searched in the database, and an index stored
 * on disk or synced would reveal their words. So the entries are decrypted
 * into an index that exists only in this tab's memory, built when search is
 * first opened and dropped when the diary locks or its keys change.
 */
export const useSearchStore = defineStore('search', () => {
  const lockStore = useLockStore()
  const entriesStore = useEntriesStore()
  const pagesStore = usePagesStore()

  // Not reactive: it can hold thousands of texts. `version` signals changes.
  const records = new Map<string, SearchRecord>()
  // Entries that can't be decrypted here, with the revision that was tried
  const unreadable = new Map<string, string>()
  const version = ref(0)

  const query = ref('')
  /** Only entries with little or no text: those to look at, or those kept as they are */
  const shortFilter = ref<'open' | 'kept' | null>(null)
  const progress = ref<{ done: number; total: number } | null>(null)
  const failed = ref(false)
  // Every entry has been read at least once since the index was dropped
  const ready = ref(false)

  // Raised when the index is dropped, so a running refresh stops
  let generation = 0
  let running: Promise<void> | null = null

  function clearIndex(): void {
    generation++
    running = null
    records.clear()
    unreadable.clear()
    progress.value = null
    failed.value = false
    ready.value = false
    version.value++
  }

  // At once (sync), so nothing readable outlives the keys
  watch(
    () => [lockStore.locked, lockStore.keyring],
    () => {
      clearIndex()
      if (lockStore.locked) {
        query.value = ''
        shortFilter.value = null
      }
    },
    { flush: 'sync' },
  )

  async function update(gen: number): Promise<void> {
    const revs = await db.listEntryRevs()
    if (gen !== generation) return

    const known = new Set(revs.map((r) => r.id))
    for (const map of [records, unreadable]) {
      for (const id of map.keys()) if (!known.has(id)) map.delete(id)
    }
    version.value++

    // Newest first, so recent entries can be found while the rest loads
    const stale = revs
      .filter((r) => (records.get(r.id)?.rev ?? unreadable.get(r.id)) !== r.rev)
      .map((r) => r.id)
      .reverse()
    for (let i = 0; i < stale.length; i += BATCH_SIZE) {
      progress.value = { done: i, total: stale.length }
      const docs = await db.getEntriesByIds(stale.slice(i, i + BATCH_SIZE))
      const entries = await Promise.all(docs.map(decryptEntry))
      if (gen !== generation) return
      for (const entry of entries) {
        records.delete(entry._id)
        unreadable.delete(entry._id)
        // decryptEntry leaves isEncrypted set when it could not decrypt
        if (entry.isEncrypted) unreadable.set(entry._id, entry._rev ?? '')
        else records.set(entry._id, toRecord(entry))
      }
      version.value++
      // Let the page react between batches
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (gen !== generation) return
    }
    ready.value = true
  }

  /**
   * Brings the index up to date. Compares revisions, so only entries that are
   * new or were changed (here or by sync) are read again.
   */
  function refresh(): Promise<void> {
    if (lockStore.locked) return Promise.resolve()
    if (running) return running
    const gen = generation
    failed.value = false
    const run = update(gen)
      .catch((e) => {
        console.error('Failed to update the search index', e)
        if (gen === generation) failed.value = true
      })
      .finally(() => {
        if (gen !== generation) return
        progress.value = null
        running = null
      })
    running = run
    return run
  }

  const terms = computed(() => parseQuery(query.value))
  const active = computed(() => terms.value.length > 0 || shortFilter.value !== null)

  const isHidden = (r: SearchRecord) => r.restricted && !lockStore.entriesUnlocked

  /** Entries whose text contains all the words, newest first. All of them without words. */
  function matchesFor(words: string[]): SearchRecord[] {
    void version.value
    const found: SearchRecord[] = []
    for (const r of records.values()) {
      // A match must not give away what a hidden entry says
      const hidden = isHidden(r)
      if (
        words.every((t) =>
          hidden ? r.folded.title.includes(t) : contains(r, t, pagesStore.isTagHidden),
        )
      ) {
        found.push(r)
      }
    }
    return found.sort(newestFirst)
  }

  /**
   * Entries with little or no text that contain the search words. Milestones
   * are left out, as their title says it all. So are hidden entries: being
   * listed would give away how little they say.
   */
  const shortMatches = computed(() =>
    shortFilter.value === null
      ? []
      : matchesFor(terms.value).filter(
          (r) => r.words <= SHORT_MAX_WORDS && !r.milestone && !isHidden(r),
        ),
  )

  const textMatches = computed(() => {
    if (shortFilter.value !== null) {
      const kept = shortFilter.value === 'kept'
      return shortMatches.value.filter((r) => r.shortOk === kept)
    }
    return terms.value.length ? matchesFor(terms.value) : []
  })

  const passesFilters = (r: SearchRecord) =>
    (!entriesStore.favoritesOnly || r.favorite) &&
    (!entriesStore.lockedOnly || r.restricted) &&
    entriesStore.filterTags.every((t) => r.tags.includes(t))

  /** The text matches that also pass the favorites, locked and tag filters. */
  const matches = computed(() => textMatches.value.filter(passesFilters))

  /** How many entries the short filter leaves out because they are fine as they are. */
  const keptCount = computed(
    () => shortMatches.value.filter((r) => r.shortOk && passesFilters(r)).length,
  )

  /** Marks an entry as short on purpose, or takes that back, and updates the list. */
  async function setShortOk(id: string, shortOk: boolean): Promise<void> {
    await entriesStore.setShortOk(id, shortOk)
    // The next refresh reads the entry again, as its revision changed
    const record = records.get(id)
    if (!record) return
    records.set(id, { ...record, shortOk })
    version.value++
  }

  /**
   * Shows only the matches in the timeline. The other filters are left out,
   * as the timeline applies them itself and they can still change.
   */
  function showInTimeline(): Promise<void> {
    return entriesStore.setTextFilter({
      query: query.value.trim(),
      terms: terms.value,
      short: shortFilter.value !== null,
      entries: textMatches.value.map(toIndexItem),
    })
  }

  const hasHiddenEntries = computed(() => {
    void version.value
    if (lockStore.entriesUnlocked) return false
    for (const r of records.values()) if (r.restricted) return true
    return false
  })

  const unreadableCount = computed(() => {
    void version.value
    return unreadable.size
  })

  function toResult(r: SearchRecord, words: string[]): SearchMatch {
    const locked = isHidden(r)
    // When only a tag, the place or the title of a file matched, show that instead of the text
    const inText = words.some((t) => r.folded.text.includes(t))
    const other = [
      ...r.tags.filter((t) => !pagesStore.isTagHidden(t)).map((t) => `#${t}`),
      r.place,
      ...r.files,
    ].filter((s) => s && words.some((t) => foldText(s).includes(t)))
    const source = inText || other.length === 0 ? r.text : other.join(' · ')
    return {
      id: r.id,
      timestamp: entryTime(r),
      title: highlight(r.title, words),
      snippet: locked ? [] : snippet(source, words),
      locked,
      restricted: r.restricted,
      words: r.words,
      hasPicture: r.hasPicture,
      hasAudio: r.hasAudio,
    }
  }

  /** The first `limit` matches with their highlights. */
  function getResults(limit: number): SearchMatch[] {
    return matches.value.slice(0, limit).map((r) => toResult(r, terms.value))
  }

  /**
   * Searches apart from the search panel, whose query and filters stay as they
   * are: entries that don't have the tag yet. They need all the words, and all
   * of the other tags if some are given; one of the two is enough to search.
   */
  function findWithoutTag(
    text: string,
    tag: string,
    limit: number,
    withTags: string[] = [],
  ): { count: number; results: SearchResult[] } {
    const words = parseQuery(text)
    if (!words.length && !withTags.length) return { count: 0, results: [] }
    const found = matchesFor(words).filter(
      (r) => !r.tags.includes(tag) && withTags.every((t) => r.tags.includes(t)),
    )
    return { count: found.length, results: found.slice(0, limit).map((r) => toResult(r, words)) }
  }

  return {
    query,
    shortFilter,
    keptCount,
    setShortOk,
    progress,
    failed,
    ready,
    active,
    matches,
    hasHiddenEntries,
    unreadableCount,
    refresh,
    getResults,
    findWithoutTag,
    showInTimeline,
  }
})
