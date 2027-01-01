import { defineStore } from 'pinia'
import { generate } from 'xksuid'
import db from '../services/db'
import { uniqueAttachmentName } from '../utils/uniqueAttachmentName'
import {
  BackupWriter,
  readBackup,
  type BackupAttachment,
  type BackupSink,
} from '../services/backup'
import { BookWriter, monthKey, type BookOptions } from '../services/book'
import type { MarkdownOptions } from '../services/markdown'
import type { ImportFile, ImportedEntry, ImportedPage } from '../services/markdownImport'
import type { Entry, MediaAttachment, PhotoFocus } from '../types'
import { changeAttachmentTitle } from '@/utils/attachmentTitles'
import { changePhotoView } from '../utils/entryPhotos'
import { ENTRY_NAMESPACE } from '../types'
import { calculateWordCount } from '../utils/calculateWordCount'
import { isImageAttachment } from '../utils/isImageAttachment'
import { planMerge } from '../utils/mergeEntries'
import { changesContent } from '../utils/entryHistory'
import { deviceOffset, entryDate, entryTime, momentOf, newestFirst, type EntryMoment } from '../utils/entryTime'
import { localDateKey } from '../utils/localDate'
import { migration } from '../utils/migration'
import { toBlob } from '../utils/toBlob'

import { useEventBus } from '@vueuse/core'
import { ENTRY_UPDATED_EVENT, type EntryUpdatedEvent } from '../types'
import {
  ENCRYPTED_ATTACHMENT_TYPE,
  decryptAttachmentData,
  encryptAttachment,
  isEncryptedAttachmentName,
  tagToken,
  type Keyring,
} from '../services/e2e'
import {
  hasEncryptedParts,
  needsEncryption,
  openEntry,
  openEntryTags,
  sealEntry,
} from '../services/entryCrypto'
import {
  decryptStoredPage,
  encryptStoredPage,
  openPage,
  pageBody,
  pageHasEncryptedParts,
  pageNeedsEncryption,
  readPageAttachment,
  sealPage,
  sealPageAttachment,
} from '../services/pageCrypto'
import { PAGE_NAMESPACE, type Page, type StoredPage } from '../types/page'
import { useLockStore } from './lock'
import { usePagesStore } from './pages'

/** Thrown when an entry would be written while the diary keys are not unlocked. */
export class EncryptionLockedError extends Error {
  constructor() {
    super('Encryption is enabled but this device has not unlocked it yet')
    this.name = 'EncryptionLockedError'
  }
}

/** The diary keys, or an error if encryption is on but not unlocked or in doubt here. */
export function requireKeyring(): Keyring | null {
  const lockStore = useLockStore()
  if (!lockStore.encryptionEnabled) return null
  if (!lockStore.keyring || lockStore.encryptionOffElsewhere) throw new EncryptionLockedError()
  return lockStore.keyring
}

// Returns the form of an entry to store. Never contains _attachments: the
// database keeps the stored attachment stubs.
async function prepareEntryForSave(entry: Entry): Promise<Entry> {
  const keyring = requireKeyring()
  if (keyring) return sealEntry(keyring, entry)
  const { _attachments, ...rest } = entry
  void _attachments
  return rest
}

/**
 * Returns the readable form of an entry. If it can't be decrypted (no keys
 * on this device yet, or damaged data) the stored form is returned, which
 * still has isEncrypted set, so it is never saved over.
 */
export async function decryptEntry(entry: Entry): Promise<Entry> {
  if (!hasEncryptedParts(entry)) return entry
  const lockStore = useLockStore()
  if (!lockStore.keyring) return entry
  try {
    return await openEntry(lockStore.keyring, entry)
  } catch (e) {
    console.error('Failed to decrypt entry', entry._id, e)
    return entry
  }
}

// How many entries to load on each side of one that is jumped to
const JUMP_MARGIN = 20

// Counts the requests for a part of the timeline. Loading takes a moment, so a
// slower earlier request must not replace what a later one shows.
let latestRange = 0

// The newest load of the entry index. An older one that it replaces waits for
// it, so that whoever asked for the older one doesn't go on with an empty index.
let latestRefresh: Promise<void> = Promise.resolve()

// Last queued field write per entry
const pendingWrites = new Map<string, Promise<unknown>>()

/**
 * Runs writes to the same entry one after another. An update saves the whole
 * entry, so two at once (a title and a favorite, say) would undo each other.
 */
function queueWrite<T>(id: string, write: () => Promise<T>): Promise<T> {
  const run = (pendingWrites.get(id) ?? Promise.resolve()).then(write)
  const settled = run
    .catch(() => {}) // the caller handles it; the next write still runs
    .then(() => {
      if (pendingWrites.get(id) === settled) pendingWrites.delete(id)
    })
  pendingWrites.set(id, settled)
  return run
}

/** An entry as the database holds it, and decrypted if that is possible here. */
export interface RawEntry {
  stored: Entry
  readable: Entry | null
}

/** Like decryptEntry, but throws instead of returning ciphertext. */
async function decryptEntryStrict(entry: Entry): Promise<Entry> {
  if (!hasEncryptedParts(entry)) return entry
  const lockStore = useLockStore()
  if (!lockStore.keyring) throw new EncryptionLockedError()
  return openEntry(lockStore.keyring, entry)
}

/** Thrown when an entry isn't any more as the user saw it before confirming. */
export class EntryChangedError extends Error {
  constructor() {
    super('An entry was changed or deleted meanwhile')
    this.name = 'EntryChangedError'
  }
}

/** What a merge did, with everything that is needed to take it back. */
export interface MergeResult {
  merged: Entry
  /** The entries as they were stored, with the data of their attachments */
  originals: Entry[]
  /** Entries that could not be removed, or were changed meanwhile, and are still there */
  remaining: string[]
}

async function isSameData(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false
  const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()])
  const other = new Uint8Array(y)
  return new Uint8Array(x).every((byte, i) => byte === other[i])
}

export type MigrationResult = { processed: number; failed: string[] }

/** Tag filters as stored: keyed tokens when encryption is on. */
export async function storedTagFilter(tags: string[]): Promise<string[]> {
  const keyring = useLockStore().keyring
  if (!keyring || tags.length === 0) return tags
  return Promise.all(tags.map((t) => tagToken(keyring, t)))
}

/** Stored form of an entry with every field and attachment encrypted. */
async function encryptStoredEntry(keyring: Keyring, doc: Entry): Promise<Entry> {
  const view = doc.isEncrypted ? await openEntry(keyring, doc) : doc
  const sealed = await sealEntry(keyring, view)
  const atts: Record<string, MediaAttachment> = {}
  for (const [name, att] of Object.entries(doc._attachments ?? {})) {
    if (isEncryptedAttachmentName(name)) {
      atts[name] = att
      continue
    }
    const data = toBlob(await db.getAttachment(doc._id, name))
    const enc = await encryptAttachment(keyring, doc._id, name, att.content_type, data)
    atts[enc.storedName] = { content_type: ENCRYPTED_ATTACHMENT_TYPE, data: enc.data }
  }
  if (Object.keys(atts).length) sealed._attachments = atts
  sealed._rev = doc._rev
  return sealed
}

/** Stored form of an entry with everything decrypted. */
async function decryptStoredEntry(keyring: Keyring, doc: Entry): Promise<Entry> {
  const view = await openEntry(keyring, doc)
  const plain: Entry = { ...view, _rev: doc._rev }
  delete plain.encryptedData
  delete plain.encryptedTags
  delete plain.isEncrypted
  const atts: Record<string, MediaAttachment> = {}
  for (const [name, att] of Object.entries(view._attachments ?? {})) {
    if (!att.storedName) {
      atts[name] = att
      continue
    }
    const raw = toBlob(await db.getAttachment(doc._id, att.storedName))
    const data = await decryptAttachmentData(
      keyring,
      doc._id,
      att.storedName,
      att.content_type,
      raw,
    )
    atts[uniqueAttachmentName(name, Object.keys(atts))] = { content_type: att.content_type, data }
  }
  if (Object.keys(atts).length) plain._attachments = atts
  else delete plain._attachments
  return plain
}

/**
 * What an entry must still say after it is encrypted or decrypted, in the
 * normalized form sealEntry stores: a missing title or text is empty, and
 * empty tags are dropped. Attachments are compared by name and type.
 */
export function entryFingerprint(entry: Entry): string {
  return JSON.stringify([
    entry.title ?? '',
    entry.content ?? '',
    entry.contentJSON ?? null,
    entry.location ?? null,
    entry.journeyEntry ?? null,
    (entry.tags ?? []).filter((t) => t !== ''),
    entry.photoView ?? null,
    entry.attachmentTitles ?? null,
    Object.entries(entry._attachments ?? {})
      .map(([name, att]) => [name, att.content_type])
      .sort(),
  ])
}

/** Which documents to convert, and how */
type Conversion<T> = [(doc: T) => boolean, (keyring: Keyring, doc: T) => Promise<T>]

/** The keys are gone from memory with the lock, so a conversion ends there too. */
function throwIfLocked(keyring: Keyring): void {
  if (useLockStore().keyring?.keyId !== keyring.keyId) throw new EncryptionLockedError()
}

/**
 * Rewrites every entry that matches `pending` with `transform`. The new
 * form is checked to read back the same before it is saved, so an entry
 * that fails is left as it was; it is checked again after saving. Failures
 * are reported, so the run can be retried.
 */
async function migrateEntries(
  pending: (doc: Entry) => boolean,
  transform: (doc: Entry) => Promise<Entry>,
  keyring: Keyring,
  onProgress?: (done: number, total: number) => void,
): Promise<MigrationResult> {
  const ids = await db.listEntryIds()
  const failed: string[] = []
  let processed = 0
  for (const [i, id] of ids.entries()) {
    throwIfLocked(keyring)
    try {
      const doc = await db.getEntry(id)
      if (pending(doc)) {
        const expected = entryFingerprint(await openEntry(keyring, doc))
        const next = await transform(doc)
        if (entryFingerprint(await openEntry(keyring, next)) !== expected) {
          throw new Error('Converted entry does not match the original; left unchanged')
        }
        await db.replaceEntryDoc(next)
        if (entryFingerprint(await openEntry(keyring, await db.getEntry(id))) !== expected) {
          throw new Error('Saved entry does not read back the same')
        }
        processed++
      }
    } catch (e) {
      console.error(`Failed to migrate entry ${id}`, e)
      failed.push(id)
    }
    onProgress?.(i + 1, ids.length)
  }
  return { processed, failed }
}

const readRawPageAttachment = async (id: string, storedName: string) =>
  toBlob(await db.getPageAttachment(id, storedName))

async function readPageAttachments(
  keyring: Keyring | null,
  page: Page,
): Promise<BackupAttachment[]> {
  const attachments: BackupAttachment[] = []
  for (const [name, att] of Object.entries(page._attachments ?? {})) {
    const data = await readPageAttachment(keyring, page, name, readRawPageAttachment)
    attachments.push({ name, contentType: att.content_type, data: data! })
  }
  return attachments
}

/** The pages a readable export may contain, and which tags of an entry it may name. */
async function readPagesForExport(keyring: Keyring | null, includeLocked = false) {
  const all: Page[] = []
  for (const doc of await db.listPages()) all.push(await openPage(keyring, doc))
  const pages = all.filter((p) => includeLocked || !p.restricted)
  const hidden = new Set(all.filter((p) => !pages.includes(p)).map((p) => p.tag))
  return { pages, shownTags: (tags?: string[]) => tags?.filter((tag) => !hidden.has(tag)) }
}

/** The same for pages, which are few and small. */
async function migratePages(
  pending: (doc: StoredPage) => boolean,
  transform: (doc: StoredPage) => Promise<StoredPage>,
  keyring: Keyring,
): Promise<MigrationResult> {
  const failed: string[] = []
  let processed = 0
  for (const doc of await db.listPages()) {
    if (!pending(doc)) continue
    throwIfLocked(keyring)
    try {
      const before = await openPage(keyring, doc)
      const same = (p: Page) =>
        JSON.stringify(pageBody(p)) === JSON.stringify(pageBody(before)) &&
        Object.keys(p._attachments ?? {}).length === Object.keys(before._attachments ?? {}).length
      const next = await transform(doc)
      if (!same(await openPage(keyring, next))) {
        throw new Error('Converted page does not match the original; left unchanged')
      }
      await db.putPage(next)
      if (!same(await openPage(keyring, await db.getPage(doc._id)))) {
        throw new Error('Saved page does not read back the same')
      }
      processed++
    } catch (e) {
      console.error(`Failed to migrate page ${doc._id}`, e)
      failed.push(doc._id)
    }
  }
  return { processed, failed }
}

/** Stores a new entry with its attachments, encrypted if encryption is on. */
async function storeWholeEntry(keyring: Keyring | null, entry: Entry): Promise<void> {
  let doc = entry
  if (keyring) {
    doc = await sealEntry(keyring, entry)
    const atts: Record<string, MediaAttachment> = {}
    for (const [name, att] of Object.entries(entry._attachments ?? {})) {
      const sealed = await encryptAttachment(keyring, entry._id, name, att.content_type, att.data)
      atts[sealed.storedName] = { content_type: ENCRYPTED_ATTACHMENT_TYPE, data: sealed.data }
    }
    if (Object.keys(atts).length) doc._attachments = atts
  }
  await db.replaceEntryDoc(doc)
}

/** Reads the files of an imported entry or page. Those that can't be read are left out. */
async function readImportFiles(
  files: ImportFile[],
): Promise<{ attachments: Record<string, MediaAttachment>; failed: number }> {
  const attachments: Record<string, MediaAttachment> = {}
  let failed = 0
  for (const { file, name, contentType, ready } of files) {
    try {
      const data = new File([await file.read()], name, { type: contentType })
      const prepared = ready ? { contentType, data } : await db.prepareAttachment(data)
      attachments[name] = { content_type: prepared.contentType, data: prepared.data }
    } catch (e) {
      console.warn('Failed to read a file of the import', e)
      failed++
    }
  }
  return { attachments, failed }
}

/** Stores a page from a backup, encrypted if encryption is on. */
async function restorePage(keyring: Keyring | null, record: StoredPage): Promise<void> {
  const { _id, _attachments, body } = record
  const doc = await sealPage(keyring, { ...body!, _id } as Page)
  const atts: Record<string, MediaAttachment> = {}
  for (const [name, att] of Object.entries(_attachments ?? {})) {
    const [stored, sealed] = await sealPageAttachment(
      keyring,
      _id,
      name,
      att.content_type,
      att.data,
    )
    atts[stored] = sealed
  }
  if (Object.keys(atts).length) doc._attachments = atts
  await db.putPage(doc)
}

// Helper to safely extract error message
function getMessageFromError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  if (typeof error === 'string') return error
  return String(error)
}

/**
 * Limits the timeline to the entries a text search found. They are fixed
 * when it is set, so an entry doesn't vanish while it is read or edited.
 */
export interface TextFilter {
  query: string
  /** Folded search words, to highlight them */
  terms: string[]
  /** Only entries with little or no text; the query can be empty then */
  short?: boolean
  entries: IndexItem[]
}

interface IndexItem {
  id: string
  /** As `entryTime`: for days, not for how long ago it was */
  timestamp: number
  /** The true moment */
  moment: number
}

interface EntriesState {
  entries: Entry[]
  loading: boolean
  error: string | null
  // New index-based approach
  /** All entries, newest first by the clock where they were written */
  entryIndex: IndexItem[]
  indexLoaded: boolean // Whether the entryIndex has been partially loaded (enough to show timeline)
  indexFullyLoaded: boolean // Whether the entryIndex has been fully loaded from DB
  visibleRangeStart: number // Start index in entryIndex
  visibleRangeEnd: number // End index in entryIndex
  // Deprecated - kept for backward compatibility during transition
  lastId: string | null
  lastTimestamp: number | null
  firstTimestamp: number | null
  allDates: string[]
  /** All tags on entries, the most used first */
  allTags: string[]
  /** When each tag was last used: the time of its newest entry, or when it was added */
  tagLastUsed: Map<string, number>
  /** When tags were added since the app was opened, whatever the time of the entry */
  tagAddedAt: Map<string, number>
  tagsLoaded: boolean
  /** Goes up whenever the user asks for the newest entry */
  newestRequests: number
  activeEntryId: string | null
  /** Entry opened from search: shown in full, as the match may be far down */
  expandedEntryId: string | null
  /** Entry to show when the timeline page opens, set by another page */
  requestedEntryId: string | null
  /** Entry the timeline should open for writing, e.g. one just added */
  editRequestId: string | null
  searchOpen: boolean
  textFilter: TextFilter | null
  favoritesOnly: boolean
  lockedOnly: boolean
  filterTags: string[]
  currentFillId: number // Tracks the latest refresh to cancel stale background loads
  onThisDayEntries: Entry[]
  /** The day (YYYY-MM-DD) they were looked up for */
  onThisDayKey: string
  unsyncedEntryIds: string[]
}

/** The index holds times as `entryTime`, the database those of the clock in UTC. */
export const toIndexItem = (doc: { id: string } & EntryMoment): IndexItem => ({
  id: doc.id,
  timestamp: entryTime(doc),
  moment: doc.timestamp,
})

interface EntryData {
  date?: string
  timestamp?: number
  /** That of this device if left out, see `Entry.utcOffset` */
  utcOffset?: number
  timeUnknown?: boolean
  title?: string
  content?: string
  contentJSON?: Entry['contentJSON']
  wordCount?: number
  location?: Entry['location']
  favorite?: boolean
  milestone?: boolean
  tags?: string[]
  restricted?: boolean
}

export const useEntriesStore = defineStore('entries', {
  state: (): EntriesState => ({
    entries: [],
    loading: false,
    error: null,
    entryIndex: [],
    indexLoaded: false,
    indexFullyLoaded: false,
    visibleRangeStart: 0,
    visibleRangeEnd: 0,
    lastId: null,
    lastTimestamp: null,
    firstTimestamp: null,
    allDates: [],
    allTags: [],
    tagLastUsed: new Map(),
    tagAddedAt: new Map(),
    tagsLoaded: false,
    newestRequests: 0,
    activeEntryId: null,
    expandedEntryId: null,
    requestedEntryId: null,
    editRequestId: null,
    searchOpen: false,
    textFilter: null,
    favoritesOnly: false,
    lockedOnly: false,
    filterTags: [],
    currentFillId: 0,
    onThisDayEntries: [],
    onThisDayKey: '',
    unsyncedEntryIds: JSON.parse(localStorage.getItem('memoir_unsynced_ids') || '[]'),
  }),
  getters: {
    // Check if there are more entries to load (older)
    hasMore: (state): boolean => {
      return state.visibleRangeEnd < state.entryIndex.length
    },

    // Check if there are newer entries to load
    hasNewer: (state): boolean => {
      return state.visibleRangeStart > 0
    },

    visibleEntryIds: (state): string[] => {
      return state.entryIndex.slice(state.visibleRangeStart, state.visibleRangeEnd).map((e) => e.id)
    },

    hasEntries: (state): boolean => state.allDates.length > 0,

    // Group entries by date
    entriesByDate: (state): Record<string, Entry[]> => {
      const grouped: Record<string, Entry[]> = {}

      const source = state.entries.filter((e) => {
        if (state.favoritesOnly && !e.favorite) return false
        if (state.lockedOnly && !e.restricted) return false
        return true
      })

      source.forEach((entry) => {
        const date = localDateKey(entryTime(entry))
        if (!grouped[date]) {
          grouped[date] = []
        }
        grouped[date].push(entry)
      })

      // Sort dates in descending order (newest first)
      return Object.keys(grouped)
        .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())
        .reduce<Record<string, Entry[]>>((result, date) => {
          // Sort entries within each date by timestamp
          result[date] = grouped[date].sort(newestFirst)
          return result
        }, {})
    },

    entriesByMonth: (state): Record<string, Entry[]> => {
      const grouped: Record<string, Entry[]> = {}
      const source = state.entries.filter((e) => {
        if (state.favoritesOnly && !e.favorite) return false
        if (state.lockedOnly && !e.restricted) return false
        return true
      })

      source.forEach((entry) => {
        if (entry.timestamp === undefined) return
        const date = entryDate(entry)
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` // YYYY-MM
        if (!grouped[key]) {
          grouped[key] = []
        }
        grouped[key].push(entry)
      })

      // Sort months in descending order
      return Object.keys(grouped)
        .sort((a, b) => b.localeCompare(a))
        .reduce<Record<string, Entry[]>>((result, key) => {
          // Sort entries within each month by timestamp
          result[key] = grouped[key].sort(newestFirst)
          return result
        }, {})
    },

    activeEntry: (state): Entry | null =>
      state.entries.find((e) => e._id === state.activeEntryId) || null,

    /** Encrypted entries are here, but not the settings to ask for the passphrase. */
    encryptionInfoMissing: (state): boolean =>
      !useLockStore().encryptionEnabled && state.entries.some((e) => e.isEncrypted),

    /** The diary can't be read here yet, so nothing should invite to write in it. */
    needsUnlock(): boolean {
      const lock = useLockStore()
      return this.encryptionInfoMissing || (lock.encryptionEnabled && !lock.keyring)
    },

    /**
     * Whether to show the box about the passphrase instead of the entries. If
     * only its information is missing, entries here can still be readable.
     */
    hideEntries(state): boolean {
      return (
        this.needsUnlock &&
        (useLockStore().encryptionEnabled || state.entries.every((e) => e.isEncrypted))
      )
    },

    isFiltered: (state): boolean =>
      state.favoritesOnly ||
      state.lockedOnly ||
      state.filterTags.length > 0 ||
      state.textFilter !== null,

    isEntrySynced:
      (state) =>
      (id: string): boolean => {
        return !state.unsyncedEntryIds.includes(id)
      },
  },

  actions: {
    /**
     * Ensures the entry index is loaded.
     * Use this for initial loads or lazy loading where existing data is sufficient.
     */
    async ensureEntryIndexLoaded(): Promise<void> {
      if (this.indexLoaded) return
      await this.refreshEntryIndex()
    },

    /**
     * Efficiently checks if there are any entries in the database.
     * Does NOT load the full index.
     */
    async checkHasEntries(): Promise<boolean> {
      try {
        return await db.hasEntries()
      } catch (error) {
        console.error('Error checking for entries:', error)
        return false
      }
    },

    /**
     * Forces a reload of the entry index from the DB.
     * Use this when filters change or external sync requires a refresh.
     * If a newer refresh starts meanwhile, this resolves when that one is done.
     */
    async refreshEntryIndex(): Promise<void> {
      let refresh = this._fillEntryIndex()
      latestRefresh = refresh
      await refresh
      while (refresh !== latestRefresh) {
        refresh = latestRefresh
        await refresh
      }
    },

    /**
     * Loads one batch of the entry index and schedules the next.
     * `fillId` and `before` (where the last batch ended) are for the later batches.
     */
    async _fillEntryIndex(fillId?: number, before?: number): Promise<void> {
      const isContinuation = fillId !== undefined
      const currentId = isContinuation ? fillId : ++this.currentFillId

      // Abort if continuation is for an old request or if already fully loaded
      if (isContinuation && (this.indexFullyLoaded || currentId !== this.currentFillId)) {
        return
      }

      try {
        if (!isContinuation) {
          this.resetIndexState()
        }

        const textFilter = this.textFilter
        if (textFilter) {
          // Matches can be anywhere in the diary, so there is no first batch
          let index = [...textFilter.entries]
          // Reading the whole index is slow, so only for the other filters
          if (this.favoritesOnly || this.lockedOnly || this.filterTags.length > 0) {
            const found = new Set(index.map((e) => e.id))
            const all = await db.getEntryIndex(
              this.favoritesOnly,
              this.lockedOnly,
              await storedTagFilter(this.filterTags),
            )
            if (currentId !== this.currentFillId) return
            index = all.filter((e) => found.has(e.id)).map(toIndexItem)
          }
          this.entryIndex = index.sort((a, b) => b.timestamp - a.timestamp)
          this.indexLoaded = true
          this.indexFullyLoaded = true
          this.loadAllDates()
          return
        }

        const batchSize = isContinuation ? 1000 : 100
        const index = await db.getEntryIndex(
          this.favoritesOnly,
          this.lockedOnly,
          await storedTagFilter(this.filterTags),
          batchSize,
          before,
        )

        // If a newer refresh has started, ignore this one
        if (currentId !== this.currentFillId) return

        // Entries that were synced meanwhile can be in the index already
        const known = new Set(this.entryIndex.map((e) => e.id))
        const added = index.filter((e) => !known.has(e.id)).map(toIndexItem)
        this.entryIndex = [...this.entryIndex, ...added].sort((a, b) => b.timestamp - a.timestamp)
        if (this.entryIndex.length > 0) {
          this.indexLoaded = true
        }

        if (index.length > 0) {
          // Continue filling in background after a short delay
          const end = index[index.length - 1].timestamp
          setTimeout(() => this._fillEntryIndex(currentId, end), 100)
        } else {
          this.indexFullyLoaded = true
          this.loadAllDates()
        }
      } catch (error) {
        console.error(
          isContinuation ? 'Error filling entry index:' : 'Error loading entry index:',
          error,
        )
        if (!isContinuation) {
          this.error = getMessageFromError(error)
        }
      }
    },

    async ensureEntryIndexFullyLoaded(): Promise<void> {
      if (this.indexFullyLoaded) return
      await this.ensureEntryIndexLoaded()
      // Wait for background filling to complete
      while (!this.indexFullyLoaded) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
    },

    resetIndexState(): void {
      this.indexLoaded = false
      this.indexFullyLoaded = false
      this.entryIndex = []
      this.tagsLoaded = false
    },

    /** Call it when the home time zone changed, as entries may then be on other days. */
    async refreshDays(): Promise<void> {
      this.onThisDayKey = ''
      if (!this.indexLoaded) return
      this.resetIndexState()
      await this.loadEntries()
    },

    toggleSearch(): void {
      this.searchOpen = !this.searchOpen
    },
    toggleFavoritesOnly(): void {
      this.favoritesOnly = !this.favoritesOnly
      this.resetIndexState()
      // Reload entries with the new filter
      this.loadEntries()
    },
    toggleLockedOnly(): void {
      this.lockedOnly = !this.lockedOnly
      this.resetIndexState()
      this.loadEntries()
    },
    setActiveEntry(id: string): void {
      this.activeEntryId = id
    },
    clearActiveEntry(): void {
      this.activeEntryId = null
    },
    loadAllDates(): void {
      const dates = new Set(this.entryIndex.map((e) => localDateKey(e.timestamp)))
      this.allDates = Array.from(dates)
    },
    async loadAllTags(): Promise<void> {
      const keyring = useLockStore().keyring
      try {
        const uses = await db.getAllTags(
          keyring ? (doc) => openEntryTags(keyring, doc) : undefined,
        )
        this.allTags = uses.map(({ name }) => name)
        this.tagLastUsed = new Map(
          uses.map(({ name, latest }) => [
            name,
            Math.max(latest, this.tagAddedAt.get(name) ?? -Infinity),
          ]),
        )
        this.tagsLoaded = true
      } catch (e) {
        // Often called without await; a query racing a bulk rewrite can fail
        console.error('Failed to load tags', e)
      }
    },
    setTagFilter(tags: string[]): void {
      this.filterTags = tags
      this.resetIndexState()
      this.loadEntries()
    },
    async setTextFilter(filter: TextFilter | null): Promise<void> {
      this.textFilter = filter
      this.resetIndexState()
      await this.loadEntries()
    },
    /** Resolves once the unfiltered entries are loaded. */
    async clearFilters(): Promise<void> {
      this.textFilter = null
      this.favoritesOnly = false
      this.lockedOnly = false
      this.filterTags = []
      this.resetIndexState()
      await this.loadEntries()
    },

    /**
     * Makes sure the newest entry of the whole diary is loaded, whatever part
     * of it or which filter is showing.
     */
    async showNewest(): Promise<void> {
      if (this.isFiltered) await this.clearFilters()
      else if (this.loading || this.hasNewer || this.entries.length === 0) await this.loadEntries()
      this.newestRequests++
    },

    /**
     * Replaces the loaded entries with a part of the index. `request` is the
     * number the caller got from latestRange; an outdated one changes nothing.
     */
    async _loadRange(request: number, start: number, end: number): Promise<boolean> {
      const ids = this.entryIndex.slice(start, end).map((e) => e.id)
      const entries = await Promise.all((await db.getEntriesByIds(ids)).map(decryptEntry))
      if (request !== latestRange) return false

      this.visibleRangeStart = start
      this.visibleRangeEnd = end
      this.entries = entries.sort(newestFirst)

      // Update backward compatibility fields
      this.firstTimestamp = this.entries[0]?.timestamp || null
      this.lastTimestamp = this.entries[this.entries.length - 1]?.timestamp || null
      this.loadAllDates()
      // Reads every tagged entry, so not on each move through the diary
      if (!this.tagsLoaded) this.loadAllTags()
      return true
    },

    // Load initial page of entries (always shows most recent first)
    async loadEntries(limit = 20): Promise<void> {
      const request = ++latestRange
      this.loading = true
      this.error = null

      try {
        await this.ensureEntryIndexLoaded()
        if (request !== latestRange) return
        await this._loadRange(request, 0, Math.min(limit, this.entryIndex.length))
      } catch (error) {
        console.error('Error loading entries:', error)
        if (request === latestRange) this.error = getMessageFromError(error)
      } finally {
        if (request === latestRange) this.loading = false
      }
    },

    async getOnThisDayEntries(): Promise<Entry[]> {
      const now = new Date()
      const today = localDateKey(now)
      // The app can stay open overnight
      if (this.onThisDayKey === today && this.onThisDayEntries.length > 0) {
        return this.onThisDayEntries
      }
      await this.ensureEntryIndexFullyLoaded()
      this.onThisDayKey = today
      // Use local date parts for matching
      const currentMonth = now.getMonth()
      const currentDay = now.getDate()
      const currentYear = now.getFullYear()

      // Get IDs of entries from same month and day but different year
      const ids = this.entryIndex
        .filter((e) => {
          const entryDate = new Date(e.timestamp)
          return (
            entryDate.getMonth() === currentMonth &&
            entryDate.getDate() === currentDay &&
            entryDate.getFullYear() < currentYear
          ) // Exclude today and future
        })
        .map((e) => e.id)

      if (ids.length === 0) {
        this.onThisDayEntries = []
        return []
      }
      const entries = await db.getEntriesByIds(ids)
      this.onThisDayEntries = await Promise.all(entries.map(decryptEntry))
      return this.onThisDayEntries
    },

    // Load the next page of entries (older entries)
    async loadMoreEntries(limit = 20): Promise<void> {
      if (this.visibleRangeEnd >= this.entryIndex.length || this.loading) return
      const request = latestRange
      this.loading = true
      this.error = null

      try {
        const newEnd = Math.min(this.visibleRangeEnd + limit, this.entryIndex.length)
        const idsToLoad = this.entryIndex.slice(this.visibleRangeEnd, newEnd).map((e) => e.id)
        const rawEntries = await db.getEntriesByIds(idsToLoad)
        const newEntries = await Promise.all(rawEntries.map(decryptEntry))
        if (request !== latestRange) return

        this.entries = [...this.entries, ...newEntries]
        this.visibleRangeEnd = newEnd

        // Update backward compatibility fields
        this.lastTimestamp = this.entries[this.entries.length - 1]?.timestamp || null
      } catch (error) {
        console.error('Error loading more entries:', error)
        if (request === latestRange) this.error = getMessageFromError(error)
      } finally {
        if (request === latestRange) this.loading = false
      }
    },

    async loadNewerEntries(limit = 20): Promise<void> {
      if (this.visibleRangeStart <= 0 || this.loading) return
      const request = latestRange
      this.loading = true
      this.error = null

      try {
        const newStart = Math.max(0, this.visibleRangeStart - limit)
        const idsToLoad = this.entryIndex.slice(newStart, this.visibleRangeStart).map((e) => e.id)
        const rawEntries = await db.getEntriesByIds(idsToLoad)
        const newEntries = await Promise.all(rawEntries.map(decryptEntry))
        if (request !== latestRange) return

        this.entries = [...newEntries, ...this.entries]
        this.visibleRangeStart = newStart

        // Update backward compatibility fields
        this.firstTimestamp = this.entries[0]?.timestamp || null
      } catch (error) {
        console.error('Error loading newer entries:', error)
        if (request === latestRange) this.error = getMessageFromError(error)
      } finally {
        if (request === latestRange) this.loading = false
      }
    },

    async jumpToEntry(id: string): Promise<void> {
      const request = ++latestRange
      this.loading = true
      this.error = null

      try {
        await this.ensureEntryIndexLoaded()

        let targetIndex = this.entryIndex.findIndex((e) => e.id === id)
        if (
          !this.indexFullyLoaded &&
          (targetIndex === -1 || targetIndex + JUMP_MARGIN >= this.entryIndex.length)
        ) {
          // Older entries are still being added in the background. An entry
          // just written for long ago is in the index before its neighbours.
          await this.ensureEntryIndexFullyLoaded()
          targetIndex = this.entryIndex.findIndex((e) => e.id === id)
        }
        if (request !== latestRange) return

        if (targetIndex === -1) {
          console.warn('Entry not found in entryIndex')
          return
        }

        const start = Math.max(0, targetIndex - JUMP_MARGIN)
        const end = Math.min(this.entryIndex.length, targetIndex + JUMP_MARGIN + 1)
        if (await this._loadRange(request, start, end)) this.setActiveEntry(id)
      } catch (error) {
        console.error('Error jumping to entry:', error)
        if (request === latestRange) this.error = getMessageFromError(error)
      } finally {
        if (request === latestRange) this.loading = false
      }
    },

    async sync(change: {
      direction: 'push' | 'pull'
      change?: { docs?: (Entry & { _deleted?: boolean })[] }
    }): Promise<void> {
      // Pages, settings and index definitions sync too, but have no date and
      // don't belong in the timeline
      const docs = (change.change?.docs || []).filter((d) => d._id.startsWith(ENTRY_NAMESPACE))
      let indexChanged = false

      if (change.direction === 'push') {
        // These entries are now synced
        const syncedIds = docs.map((d) => d._id)
        this.markAsSynced(syncedIds)
      }

      if (docs.length === 0) return

      for (const doc of docs) {
        if (doc._deleted) {
          this._removeEntryFromIndex(doc._id)
          // Also remove from visible entries if present
          this.entries = this.entries.filter((e) => e._id !== doc._id)
          indexChanged = true
        } else {
          // It's an update or insert
          // Decrypted, as the index can be filtered by tags
          const decrypted = await decryptEntry(doc)
          this._updateEntryInIndex(decrypted)
          // Update visible entry object if present
          this.updateEntryInState(doc._id, decrypted)
          indexChanged = true

          // If new entry wasn't in visible list but should be (e.g. top of list),
          // simply reloading the visible range below handles it.
        }
      }

      if (indexChanged) {
        const request = latestRange
        // Reload currently visible slice to ensure order and completeness (e.g. new insertions shifting things)
        const idsToLoad = this.entryIndex
          .slice(this.visibleRangeStart, this.visibleRangeEnd)
          .map((e) => e.id)

        if (idsToLoad.length > 0) {
          const rawEntries = await db.getEntriesByIds(idsToLoad)
          const entries = await Promise.all(rawEntries.map(decryptEntry))
          // Unless the user has moved to another part meanwhile
          if (request === latestRange) this.entries = entries
        } else if (this.indexFullyLoaded && this.entryIndex.length > 0 && request === latestRange) {
          // The first entries of a diary that was empty until now
          await this.loadEntries()
        } else {
          this.entries = []
        }

        // Update backward compatibility fields
        this.firstTimestamp = this.entries[0]?.timestamp || null
        this.lastTimestamp = this.entries[this.entries.length - 1]?.timestamp || null

        this.loadAllDates()
        this.loadAllTags()
      }
    },

    _removeEntryFromIndex(id: string): void {
      if (this.textFilter) {
        this.textFilter.entries = this.textFilter.entries.filter((e) => e.id !== id)
      }
      const idx = this.entryIndex.findIndex((e) => e.id === id)
      if (idx !== -1) {
        this.entryIndex.splice(idx, 1)
      }
    },

    markAsUnsynced(id: string): void {
      if (!this.unsyncedEntryIds.includes(id)) {
        this.unsyncedEntryIds.push(id)
        localStorage.setItem('memoir_unsynced_ids', JSON.stringify(this.unsyncedEntryIds))
      }
    },

    markAsSynced(ids: string[]): void {
      if (ids.length === 0) return
      const initialLen = this.unsyncedEntryIds.length
      this.unsyncedEntryIds = this.unsyncedEntryIds.filter((id) => !ids.includes(id))
      if (this.unsyncedEntryIds.length !== initialLen) {
        localStorage.setItem('memoir_unsynced_ids', JSON.stringify(this.unsyncedEntryIds))
      }
    },

    _updateEntryInIndex(entry: Entry): void {
      const matchesFavorites = !this.favoritesOnly || entry.favorite
      const matchesLocked = !this.lockedOnly || entry.restricted
      const matchesTags =
        this.filterTags.length === 0 || this.filterTags.every((t) => (entry.tags || []).includes(t))

      const matchesText =
        !this.textFilter || this.textFilter.entries.some((e) => e.id === entry._id)

      const indexInIndex = this.entryIndex.findIndex((e) => e.id === entry._id)

      if (matchesFavorites && matchesLocked && matchesTags && matchesText) {
        const indexItem = toIndexItem({ ...momentOf(entry), id: entry._id })

        if (indexInIndex !== -1) {
          // Already in index. Check if simple update or move needed.
          if (this.entryIndex[indexInIndex].timestamp !== indexItem.timestamp) {
            // Timestamp changed, remove and re-insert
            this.entryIndex.splice(indexInIndex, 1)
            const newIdx = this.entryIndex.findIndex((e) => e.timestamp < indexItem.timestamp)
            if (newIdx === -1) {
              this.entryIndex.push(indexItem)
            } else {
              this.entryIndex.splice(newIdx, 0, indexItem)
            }
          } else {
            // Stays in its place
            this.entryIndex[indexInIndex] = indexItem
          }
        } else {
          // Not in index, insert it
          const newIdx = this.entryIndex.findIndex((e) => e.timestamp < indexItem.timestamp)
          if (newIdx === -1) {
            this.entryIndex.push(indexItem)
          } else {
            this.entryIndex.splice(newIdx, 0, indexItem)
          }
        }
      } else {
        // Should not be in index
        if (indexInIndex !== -1) {
          this.entryIndex.splice(indexInIndex, 1)
        }
      }
    },

    /** Keeps the loaded entries matching their range after one was put in the index. */
    _keepVisibleRange(added: Entry): void {
      const at = this.entryIndex.findIndex((e) => e.id === added._id)
      if (at === -1 || at >= this.visibleRangeEnd) return
      this.visibleRangeEnd++
      if (at < this.visibleRangeStart) this.visibleRangeStart++
      else this.entries = [...this.entries, added].sort(newestFirst)
    },

    /**
     * Adds a new entry. With `show` it joins the loaded part of the timeline
     * wherever it is, for callers that go to it next.
     */
    async addEntry(entryData: EntryData, { show = true } = {}): Promise<Entry> {
      this.error = null

      try {
        const now = new Date()
        const timestamp =
          entryData.timestamp ??
          (entryData.date ? new Date(entryData.date).getTime() : now.getTime())
        const entry: Entry = {
          // Ids can't express times before 1970; entries are sorted by timestamp
          _id: `${ENTRY_NAMESPACE}${generate(false, Math.max(timestamp, 0))}`,
          date: new Date(timestamp).toISOString(),
          timestamp,
          utcOffset: entryData.utcOffset ?? deviceOffset(timestamp),
          ...(entryData.timeUnknown && { timeUnknown: true }),
          createdAt: now.getTime(),
          title: entryData.title || '',
          content: entryData.content || '',
          contentJSON: entryData.contentJSON,
          wordCount: calculateWordCount(entryData.content ?? ''),
          favorite: entryData.favorite ?? false,
          ...(entryData.milestone && { milestone: true }),
          location: entryData.location,
          tags: entryData.tags || [],
          restricted: entryData.restricted ?? false,
        }

        // If encrypted, we save the encrypted version, but keep the plain version for UI state
        const entryToSave = await prepareEntryForSave({ ...entry })
        // Apply the new revision to our local entry so later updates don't conflict
        entry._rev = await db.addEntry(entryToSave)

        this.markAsUnsynced(entry._id)

        // Efficiently update local index
        this._updateEntryInIndex(entry)

        if (!show) {
          this._keepVisibleRange(entry)
          this.loadAllDates()
          this.loadAllTags()
          return entry
        }

        // We still add it to 'entries' (the visible list) because the UI usually expects
        // the newly added entry to be visible (it's usually "Today").
        // If sorting or filtering would exclude it, the next UI refresh would hide it,
        // but for immediate feedback we keep it if reasonable.
        // Actually, if it doesn't match filters, we probably shouldn't show it?
        // But the user just created it.
        // Let's stick to the previous behavior for 'entries' but restricted by filters if possible?
        // Previous behavior: this.entries.push(entry); sort...
        // If I created a non-favorite while in Favorites only, it would appear and then disappear on reload.
        // Let's keep it simple and consistent with previous behavior for 'entries' for now,
        // but typically one switches to "All" when creating.
        // The important part is entryIndex update.

        const at = this.entryIndex.findIndex((e) => e.id === entry._id)
        // Until the index is complete, entries can be missing right before the last one
        const mayMissEntries = !this.indexFullyLoaded && at > 0 && at === this.entryIndex.length - 1
        if (
          at !== -1 &&
          (at < this.visibleRangeStart || at > this.visibleRangeEnd || mayMissEntries)
        ) {
          // Not next to the loaded entries: go to its part of the timeline.
          // Just adding it would hide the entries in between for good.
          await this.jumpToEntry(entry._id)
        } else {
          this.entries.push(entry)
          this.entries.sort(newestFirst)
          if (at !== -1) this.visibleRangeEnd++
        }

        this.loadAllDates()
        this.loadAllTags()

        return entry
      } catch (error) {
        console.error('Error adding entry:', error)
        this.error = getMessageFromError(error)
        throw error
      }
    },

    /** Callers report a failure; it isn't one of the timeline, so `error` stays unset. */
    async uploadEntryImage(id: string, file: File): Promise<void> {
      await this.addAttachmentFile(id, file)
      await this.showStoredEntry(id)
    },

    /**
     * Stores several pictures, given one after another. The entry is shown
     * with them only at the end: each time it changes, it reads all its
     * pictures again, which takes ever longer with many of them.
     */
    async uploadEntryImages(
      upload: (
        store: (id: string, file: File, immichId?: string) => Promise<void>,
      ) => Promise<void>,
    ): Promise<void> {
      const changed = new Set<string>()
      try {
        await upload(async (id, file, immichId) => {
          await this.addAttachmentFile(id, file, immichId)
          changed.add(id)
        })
      } finally {
        for (const id of changed) {
          try {
            await this.showStoredEntry(id)
          } catch (error) {
            // The pictures are stored; the entry may have been deleted meanwhile
            console.error('Failed to show an entry with its new pictures', error)
          }
        }
      }
    },

    async uploadEntryAudio(id: string, file: File): Promise<void> {
      this.error = null
      try {
        await this.addAttachmentFile(id, file)
        await this.showStoredEntry(id)
      } catch (error) {
        console.error('Error uploading entry audio:', error)
        this.error = getMessageFromError(error)
        throw error
      }
    },

    /** Doesn't show it yet, see showStoredEntry. */
    async addAttachmentFile(id: string, file: File, immichId?: string): Promise<void> {
      const keyring = requireKeyring()
      if (keyring) {
        const current = await decryptEntryStrict(await db.getEntry(id))
        const name = uniqueAttachmentName(file.name, Object.keys(current._attachments ?? {}))
        const { contentType, data } = await db.prepareAttachment(file, immichId)
        const sealed = await encryptAttachment(keyring, id, name, contentType, data)
        await db.putAttachment(id, sealed.storedName, ENCRYPTED_ATTACHMENT_TYPE, sealed.data)
      } else {
        await db.addAttachment(id, file, immichId)
      }
    },

    /** What is stored for an entry, to look at. Not in a form to save. */
    async getRawEntry(id: string): Promise<RawEntry> {
      const stored = await db.getEntry(id)
      if (!hasEncryptedParts(stored)) return { stored, readable: stored }
      try {
        const readable = { ...(await decryptEntryStrict(stored)) }
        // Only says that this copy is decrypted, the entry itself is encrypted
        delete readable.isEncrypted
        return { stored, readable }
      } catch (e) {
        console.error('Failed to decrypt entry', id, e)
        return { stored, readable: null }
      }
    },

    async showStoredEntry(id: string): Promise<void> {
      const entry = await decryptEntry(await db.getEntry(id))

      const bus = useEventBus<EntryUpdatedEvent>(ENTRY_UPDATED_EVENT)
      bus.emit({ entry })

      this.updateEntryInState(id, entry)
      this.markAsUnsynced(id)
    },

    /** Finds where an attachment, named as the user sees it, is stored. */
    async resolveAttachment(
      id: string,
      filename: string,
    ): Promise<{ storedName: string; contentType: string } | null> {
      let entry = this.entries.find((e) => e._id === id)
      if (!entry?._attachments?.[filename]) entry = await decryptEntryStrict(await db.getEntry(id))
      const att = entry._attachments?.[filename]
      if (!att?.storedName) return null
      return { storedName: att.storedName, contentType: att.content_type }
    },

    async getEntryImage(id: string, filename: string): Promise<Blob | Buffer> {
      const stored = isEncryptedAttachmentName(filename)
        ? null
        : await this.resolveAttachment(id, filename)
      if (!stored) return await db.getAttachment(id, filename)
      const keyring = useLockStore().keyring
      if (!keyring) throw new EncryptionLockedError()
      const data = await db.getAttachment(id, stored.storedName)
      return decryptAttachmentData(keyring, id, stored.storedName, stored.contentType, toBlob(data))
    },

    async deleteEntryAttachment(id: string, filename: string): Promise<void> {
      return queueWrite(id, async () => {
        const stored = await this.resolveAttachment(id, filename)
        await db.deleteAttachment(id, stored?.storedName ?? filename)
        const entry = await decryptEntry(await db.getEntry(id))
        this.updateEntryInState(id, entry)
        this.markAsUnsynced(id)
        // Or a new file of that name would get the title
        if (!entry.attachmentTitles?.[filename]) return
        const attachmentTitles = changeAttachmentTitle(entry.attachmentTitles, filename, '')
        await this._writeEntry(id, { attachmentTitles }, { reloadLists: false })
      })
    },

    /** Gives a file of an entry a title, or takes it away if `title` is empty. */
    async setAttachmentTitle(id: string, name: string, title: string): Promise<void> {
      return queueWrite(id, async () => {
        const entry = await decryptEntryStrict(await db.getEntry(id))
        // It may have been deleted while the title was written
        if (!entry._attachments?.[name]) return
        const attachmentTitles = changeAttachmentTitle(entry.attachmentTitles, name, title)
        await this._writeEntry(id, { attachmentTitles }, { reloadLists: false })
      })
    },

    async deleteEntryImage(id: string, filename: string): Promise<void> {
      await this.deleteEntryAttachment(id, filename)
    },

    async toggleFavorite(id: string): Promise<void> {
      return queueWrite(id, async () => {
        // Entries on a collection's page may not be loaded in the timeline
        const entry = this.entries.find((e) => e._id === id) ?? (await db.getEntry(id))
        const newEntry = await db.updateEntry(id, { favorite: !entry.favorite })
        this.updateEntryInState(id, await decryptEntry(newEntry))
        this.markAsUnsynced(id)
      })
    },

    /** Marks an entry as short on purpose, or takes that back. */
    async setShortOk(id: string, shortOk: boolean): Promise<void> {
      return queueWrite(id, async () => {
        const newEntry = await db.updateEntry(id, { shortOk })
        this.updateEntryInState(id, await decryptEntry(newEntry))
        this.markAsUnsynced(id)
      })
    },

    /**
     * Makes a picture the main one of its entry (or no longer), or sets what
     * stays in view where it is cropped. A focus of null means automatic.
     */
    async setPhotoView(
      id: string,
      name: string,
      change: { main?: boolean; focus?: PhotoFocus | null },
    ): Promise<void> {
      return queueWrite(id, async () => {
        const { photoView } = await decryptEntryStrict(await db.getEntry(id))
        await this._writeEntry(id, { photoView: changePhotoView(photoView, name, change) }, { reloadLists: false })
      })
    },

    // Update an existing entry
    async updateEntry(id: string, changes: Partial<Entry>): Promise<void> {
      return queueWrite(id, () => this._writeEntry(id, changes))
    },

    /**
     * Adds a tag to several entries, or removes it from them. The tag and
     * date lists are only rebuilt once, at the end.
     */
    async setTagOnEntries(
      ids: string[],
      tag: string,
      present: boolean,
      onProgress?: (done: number, total: number) => void,
    ): Promise<void> {
      await this._changeTags(
        ids,
        (tags) => {
          if (tags.includes(tag) === present) return tags
          return present ? [...tags, tag] : tags.filter((t) => t !== tag)
        },
        onProgress,
      )
    },

    /** Renames a tag on the given entries. One that has both names keeps one. */
    async renameTagOnEntries(
      ids: string[],
      from: string,
      to: string,
      onProgress?: (done: number, total: number) => void,
    ): Promise<void> {
      await this._changeTags(
        ids,
        (tags) =>
          tags.includes(from) ? [...new Set(tags.map((t) => (t === from ? to : t)))] : tags,
        onProgress,
        false,
      )
    },

    /** `change` returns the same array for an entry to leave alone. */
    async _changeTags(
      ids: string[],
      change: (tags: string[]) => string[],
      onProgress?: (done: number, total: number) => void,
      isEdit = true,
    ): Promise<void> {
      try {
        for (const [i, id] of ids.entries()) {
          onProgress?.(i, ids.length)
          await queueWrite(id, async () => {
            const { tags = [] } = await decryptEntryStrict(await db.getEntry(id))
            const changed = change(tags)
            if (changed !== tags) {
              await this._writeEntry(id, { tags: changed }, { reloadLists: false, isEdit })
            }
          })
        }
      } finally {
        this.loadAllDates()
        await this.loadAllTags()
      }
    },

    /** `isEdit` is false for changes that aren't about the entry itself. */
    async _writeEntry(
      id: string,
      changes: Partial<Entry>,
      { reloadLists = true, isEdit = true } = {},
    ): Promise<void> {
      this.error = null

      try {
        // If content is updated, recalculate word count
        if (changes.content !== undefined) {
          changes.wordCount = calculateWordCount(changes.content)
        }

        if (changes.timestamp !== undefined && changes.date === undefined) {
          changes.date = new Date(changes.timestamp).toISOString()
        } else if (changes.date !== undefined && changes.timestamp === undefined) {
          changes.timestamp = new Date(changes.date).getTime()
        }
        // A new time without a zone was chosen on this device's clock
        if (changes.timestamp !== undefined && changes.utcOffset === undefined) {
          changes.utcOffset = deviceOffset(changes.timestamp)
        }
        if (changes.timestamp !== undefined && !changes.timeUnknown) {
          changes.timeUnknown = undefined
        }

        // Fetch current to ensure we have full data for encryption
        let currentEntry = this.entries.find((e) => e._id === id)
        if (!currentEntry) {
          currentEntry = await db.getEntry(id)
        }
        // Decrypt if needed. Throws rather than saving over an entry that
        // can't be read, which would replace its content with blanks.
        currentEntry = await decryptEntryStrict(currentEntry)

        if (isEdit && changesContent(currentEntry, changes)) changes.modifiedAt = Date.now()

        const merged = { ...currentEntry, ...changes }
        const entryToSave = await prepareEntryForSave(merged)

        const newEntry = await db.updateEntry(id, entryToSave)

        for (const tag of merged.tags ?? []) {
          if (!currentEntry.tags?.includes(tag)) this.tagAddedAt.set(tag, Date.now())
        }

        // Use the plain 'merged' entry for state, but update _rev
        merged._rev = newEntry._rev

        const bus = useEventBus<EntryUpdatedEvent>(ENTRY_UPDATED_EVENT)
        bus.emit({ entry: merged, before: currentEntry })

        this.updateEntryInState(id, merged)
        this.markAsUnsynced(id)

        // Update entryIndex locally
        this._updateEntryInIndex(merged)

        if (reloadLists) {
          this.loadAllDates()
          this.loadAllTags()
        }
      } catch (error) {
        console.error('Error updating entry:', error)
        this.error = getMessageFromError(error)
        throw error
      }
    },

    updateEntryInState(id: string, newEntry: Entry): void {
      const index = this.entries.findIndex((entry) => entry._id === id)
      if (index !== -1) {
        this.entries[index] = newEntry
      }
    },
    // Delete an entry
    async deleteEntry(id: string): Promise<void> {
      this.error = null

      try {
        await db.deleteEntry(id)

        // Remove the entry from the state
        this.entries = this.entries.filter((entry) => entry._id !== id)

        // Remove from unsynced IDs if present (no need to sync deletion of non-existing doc locally, but PouchDB handles deletion sync)
        // Actually, if we delete it, we still want to ensure the deletion syncs.
        // But for "unsyncedEntryIds", if we delete it, we can probably remove it from our internal list
        // because we won't show it in the UI anymore.
        // BUT if we restore a deleted item? PouchDB doesn't really do that easily without a new revision.
        // Let's just remove it from our tracking for simplicity as it disappears from UI.
        this.markAsSynced([id])

        // Remove from entryIndex
        this._removeEntryFromIndex(id)

        this.loadAllDates()
        this.loadAllTags()
      } catch (error) {
        console.error('Error deleting entry:', error)
        this.error = getMessageFromError(error)
        throw error
      }
    },

    /**
     * Merges entries into one with the date and headline of `mainId`. `seen`
     * are the readable entries the user agreed to merge; if one was changed
     * since, nothing happens and EntryChangedError is thrown.
     *
     * The result is a new entry, saved in one write and read back before the
     * old ones are deleted. So an interruption leaves too much, never too
     * little. An existing entry would be less safe to write to: a change to it
     * on another device could replace the merged text without notice.
     */
    async mergeEntries(
      seen: Entry[],
      mainId: string,
      formatDay: (entry: Entry) => string,
    ): Promise<MergeResult> {
      const keyring = requireKeyring()
      const originals: Entry[] = []
      const views: Entry[] = []
      const data = new Map<string, Blob>()
      const keyOf = (id: string, name: string) => JSON.stringify([id, name])
      for (const { _id: id, _rev } of seen) {
        // After writes that are on their way
        const doc = await queueWrite(id, () => db.getEntry(id)).catch((e) => {
          throw (e as { status?: number }).status === 404 ? new EntryChangedError() : e
        })
        if (doc._rev !== _rev) throw new EntryChangedError()
        const view = await decryptEntryStrict(doc)
        views.push(view)
        const stored: Record<string, MediaAttachment> = {}
        for (const [name, att] of Object.entries(view._attachments ?? {})) {
          const storedName = att.storedName ?? name
          const raw = toBlob(await db.getAttachment(id, storedName))
          stored[storedName] = {
            content_type: doc._attachments![storedName].content_type,
            data: raw,
          }
          data.set(
            keyOf(id, name),
            att.storedName
              ? await decryptAttachmentData(keyring!, id, storedName, att.content_type, raw)
              : raw,
          )
        }
        originals.push({ ...doc, _attachments: stored })
      }

      const plan = planMerge(views, mainId, formatDay)
      const plain: Entry = {
        ...plan.entry,
        modifiedAt: Date.now(),
        _id: `${ENTRY_NAMESPACE}${generate(false, Math.max(plan.entry.timestamp, 0))}`,
      }
      const doc = await prepareEntryForSave(plain)
      const atts: Record<string, MediaAttachment> = {}
      for (const { entryId, name, newName, contentType } of plan.attachments) {
        const blob = data.get(keyOf(entryId, name))!
        if (keyring) {
          const sealed = await encryptAttachment(keyring, plain._id, newName, contentType, blob)
          atts[sealed.storedName] = { content_type: ENCRYPTED_ATTACHMENT_TYPE, data: sealed.data }
        } else {
          atts[newName] = { content_type: contentType, data: blob }
        }
      }
      if (Object.keys(atts).length) doc._attachments = atts

      const rev = await db.replaceEntryDoc(doc)
      let merged: Entry
      try {
        const saved = await this.readFullEntry(plain._id)
        merged = saved.view
        const expected = Object.fromEntries(
          plan.attachments.map((a) => [a.newName, { content_type: a.contentType }]),
        )
        const same =
          entryFingerprint(merged) ===
          entryFingerprint({ ...plain, _attachments: expected as Entry['_attachments'] })
        if (!same) throw new Error('The merged entry does not read back the same')
        for (const { entryId, name, newName } of plan.attachments) {
          const found = saved.attachments.find((a) => a.name === newName)
          if (!found || !(await isSameData(found.data, data.get(keyOf(entryId, name))!))) {
            throw new Error('A file of the merged entry does not read back the same')
          }
        }
      } catch (e) {
        await db.deleteEntryRevisions([{ id: plain._id, rev }]).catch(() => {})
        throw e
      }

      // From here on everything is in the merged entry, so a failure isn't one of the merge
      const remaining = await db
        .deleteEntryRevisions(originals.map((e) => ({ id: e._id, rev: e._rev! })))
        .catch(async (e) => {
          console.error('Failed to remove merged entries', e)
          const left = await db.getEntriesByIds(originals.map((o) => o._id)).catch(() => originals)
          return left.map((o) => o._id)
        })
      this._replaceEntries(
        [merged],
        originals.map((e) => e._id).filter((id) => !remaining.includes(id)),
      )
      return { merged, originals, remaining }
    },

    /**
     * Brings back the entries as they were before a merge, then removes the
     * merged one. If that was changed since, it stays. Returns whether it is
     * gone. Can be called again after a failure.
     */
    async undoMerge({ merged, originals }: MergeResult): Promise<boolean> {
      const present = new Set((await db.getEntriesByIds(originals.map((e) => e._id))).map((e) => e._id))
      for (const original of originals) {
        if (present.has(original._id)) continue
        const doc = { ...original, _attachments: { ...original._attachments } }
        // The id is free again, and storing may replace the data
        delete doc._rev
        for (const [name, att] of Object.entries(doc._attachments)) {
          doc._attachments[name] = { ...att }
        }
        await db.replaceEntryDoc(doc)
      }
      const restored = await db.getEntriesByIds(originals.map((e) => e._id))
      if (restored.length < originals.length) throw new Error('An entry could not be brought back')
      const kept = await db.deleteEntryRevisions([{ id: merged._id, rev: merged._rev! }])
      this._replaceEntries(
        await Promise.all(restored.map(decryptEntry)),
        kept.length ? [] : [merged._id],
      )
      return !kept.length
    },

    /** Shows entries that were stored in place of others. Views that hold entries follow this. */
    _replaceEntries(added: Entry[], removedIds: string[]): void {
      const wasFound = removedIds.some((id) => this.textFilter?.entries.some((e) => e.id === id))
      for (const id of removedIds) {
        const at = this.entryIndex.findIndex((e) => e.id === id)
        if (at !== -1 && at < this.visibleRangeStart) this.visibleRangeStart--
        if (at !== -1 && at < this.visibleRangeEnd) this.visibleRangeEnd--
        this._removeEntryFromIndex(id)
      }
      this.entries = this.entries.filter((e) => !removedIds.includes(e._id))
      this.onThisDayEntries = this.onThisDayEntries.filter((e) => !removedIds.includes(e._id))
      this.markAsSynced(removedIds)

      for (const entry of added) {
        this.markAsUnsynced(entry._id)
        // Already there, such as one that could not be removed
        if (this.entryIndex.some((e) => e.id === entry._id)) continue
        if (wasFound) {
          this.textFilter!.entries.push(toIndexItem({ ...momentOf(entry), id: entry._id }))
          this.textFilter!.entries.sort((a, b) => b.timestamp - a.timestamp)
        }
        this._updateEntryInIndex(entry)
        const at = this.entryIndex.findIndex((e) => e.id === entry._id)
        const mayMissEntries = !this.indexFullyLoaded && at === this.entryIndex.length - 1
        // Right after the loaded entries: it may be in place of the last one
        if (at === this.visibleRangeEnd && !mayMissEntries) {
          this.visibleRangeEnd++
          this.entries.push(entry)
        } else {
          this._keepVisibleRange(entry)
        }
      }
      this.loadAllDates()
      this.loadAllTags()
    },

    /**
     * Scans entries for images starting from a given index.
     * Used for lazy loading in GalleryView.
     */
    async scanForImages(
      startIndex: number,
      minImages = 20,
    ): Promise<{ entries: Entry[]; nextIndex: number }> {
      await this.ensureEntryIndexLoaded()

      const foundEntries: Entry[] = []
      let currentIndex = startIndex
      const batchSize = 50

      while (foundEntries.length < minImages && currentIndex < this.entryIndex.length) {
        const idsBatch = this.entryIndex
          .slice(currentIndex, currentIndex + batchSize)
          .map((e) => e.id)

        if (idsBatch.length === 0) break

        const rawEntries = await db.getEntriesByIds(idsBatch)
        const entries = await Promise.all(rawEntries.map(decryptEntry))

        // Filter for entries that have image attachments
        const withImages = entries.filter((e) => {
          if (!e._attachments) return false
          const atts = Object.entries(e._attachments) as [string, { content_type: string }][]
          return atts.some(([filename, meta]) => isImageAttachment(filename, meta.content_type))
        })

        foundEntries.push(...withImages)
        currentIndex += idsBatch.length
      }

      return { entries: foundEntries, nextIndex: currentIndex }
    },

    /**
     * Streams every entry and page, decrypted and with its attachments, into
     * a backup that opens with the diary's passphrase or recovery key. Throws
     * if one can't be read, so a backup is never silently incomplete. Returns
     * the number of entries.
     */
    async exportBackup(
      sink: BackupSink,
      onProgress?: (done: number, total: number) => void,
    ): Promise<number> {
      const keyring = requireKeyring()
      const settings = useLockStore().encryptionSettings
      if (!keyring || !settings) throw new Error('A backup needs encryption')
      const ids = await db.listEntryIds()
      const writer = await BackupWriter.create(sink, keyring, settings)
      for (const [i, id] of ids.entries()) {
        const { view, attachments } = await this.readFullEntry(id)
        await writer.addEntry(view, attachments)
        onProgress?.(i + 1, ids.length)
      }
      for (const doc of await db.listPages()) {
        const page = await openPage(keyring, doc)
        await writer.addPage(page, await readPageAttachments(keyring, page))
      }
      await writer.finish()
      return ids.length
    },

    /** Reads one entry and its attachments, or throws if any part is unreadable. */
    async readFullEntry(id: string): Promise<{ view: Entry; attachments: BackupAttachment[] }> {
      const view = await decryptEntryStrict(await db.getEntry(id))
      const attachments: BackupAttachment[] = []
      for (const [name, att] of Object.entries(view._attachments ?? {})) {
        const data = toBlob(await this.getEntryImage(id, name))
        attachments.push({ name, contentType: att.content_type, data })
      }
      return { view, attachments }
    },

    /**
     * Writes the entries `heads` (oldest first, see `db.listEntryHeads`) as a
     * readable, unencrypted book into `sink`. Throws if an entry can't be
     * read, so a book never silently misses one. Tags of locked collections
     * stay out unless `includeLocked`.
     */
    async exportBook(
      heads: { id: string; timestamp: number }[],
      sink: BackupSink,
      options: Omit<BookOptions, 'months'> & { includeLocked?: boolean },
      onProgress?: (done: number, total: number) => void,
    ): Promise<{ skippedAttachments: number }> {
      const { shownTags } = await readPagesForExport(requireKeyring(), options.includeLocked)
      const months = [...new Set(heads.map((h) => monthKey(h.timestamp)))]
      const book = await BookWriter.create(sink, { ...options, months })
      for (const [i, { id, timestamp }] of heads.entries()) {
        const { view, attachments } = await this.readFullEntry(id)
        await book.addEntry({ ...view, timestamp, tags: shownTags(view.tags) }, attachments)
        onProgress?.(i + 1, heads.length)
      }
      return book.finish()
    },

    /**
     * Writes the entries `heads` and their collections, or all collections
     * with `allPages`, as readable, unencrypted Markdown files. Throws if one
     * can't be read. Locked collections and their tags stay out unless
     * `includeLocked`.
     */
    async exportMarkdown(
      heads: { id: string; timestamp: number }[],
      sink: BackupSink,
      options: MarkdownOptions & { includeLocked?: boolean; allPages?: boolean },
      onProgress?: (done: number, total: number) => void,
    ): Promise<void> {
      const keyring = requireKeyring()
      const { pages, shownTags } = await readPagesForExport(keyring, options.includeLocked)
      // Loaded when needed, to keep the app's own file small
      const { MarkdownWriter } = await import('../services/markdown')
      const writer = new MarkdownWriter(sink, options, pages)
      for (const [i, { id, timestamp }] of heads.entries()) {
        const { view, attachments } = await this.readFullEntry(id)
        await writer.addEntry({ ...view, tags: shownTags(view.tags) }, timestamp, attachments)
        onProgress?.(i + 1, heads.length)
      }
      for (const page of options.allPages ? pages : writer.usedPages()) {
        await writer.addPage(page, await readPageAttachments(keyring, page))
      }
      await writer.finish()
    },

    /**
     * Adds the entries and pages of a backup file that are not in the diary
     * yet. Those that already exist are left as they are. With encryption on,
     * restored ones are encrypted like any other. `restored` and `skipped`
     * count entries, `pages` counts restored pages. For `secret` see readBackup.
     */
    async restoreBackup(
      file: Blob,
      secret: string | Keyring,
      onProgress?: (doneBytes: number, totalBytes: number) => void,
    ): Promise<{ restored: number; skipped: number; pages: number }> {
      const keyring = requireKeyring()
      const existing = new Set(await db.listEntryIds())
      for (const page of await db.listPages()) existing.add(page._id)
      let pages = 0
      let restored = 0
      let skipped = 0
      try {
        await readBackup(file, secret, async (entry, progress) => {
          if (entry._id?.startsWith(PAGE_NAMESPACE)) {
            if (!existing.has(entry._id)) {
              await restorePage(keyring, entry as unknown as StoredPage)
              existing.add(entry._id)
              pages++
            }
          } else if (!entry._id?.startsWith(ENTRY_NAMESPACE) || existing.has(entry._id)) {
            skipped++
          } else {
            await storeWholeEntry(keyring, entry)
            existing.add(entry._id)
            this.markAsUnsynced(entry._id)
            restored++
          }
          onProgress?.(progress.bytes, progress.total)
        })
      } finally {
        await this.showAdded(restored, pages)
      }
      return { restored, skipped, pages }
    },

    /** Loads what is on the screen again after many entries or pages were added. */
    async showAdded(entries: number, pages: number): Promise<void> {
      if (entries > 0) {
        this.resetIndexState()
        await this.loadEntries()
        this.loadAllTags()
      }
      if (pages > 0) await usePagesStore().load()
    },

    /**
     * Stores what `planImport` found. Returns how many pictures and recordings
     * could not be read; their entries are stored without them. If it fails
     * midway, what was stored stays, and importing again adds the rest.
     */
    async importEntries(
      entries: ImportedEntry[],
      pages: ImportedPage[],
      onProgress?: (done: number, total: number) => void,
    ): Promise<number> {
      const keyring = requireKeyring()
      let failedFiles = 0
      let storedPages = 0
      let stored = 0
      try {
        for (const { page, files } of pages) {
          const { attachments, failed } = await readImportFiles(files)
          failedFiles += failed
          const { _id, ...body } = page
          if (body.cover && !attachments[body.cover]) body.cover = undefined
          await restorePage(keyring, { _id, body, _attachments: attachments })
          storedPages++
        }
        for (const { entry, files } of entries) {
          const { attachments, failed } = await readImportFiles(files)
          failedFiles += failed
          const _attachments = Object.keys(attachments).length ? attachments : undefined
          await storeWholeEntry(keyring, { ...entry, ...(_attachments && { _attachments }) })
          this.markAsUnsynced(entry._id)
          stored++
          onProgress?.(stored, entries.length)
        }
      } finally {
        await this.showAdded(stored, storedPages)
      }
      return failedFiles
    },

    /** Number of entries and pages that still have unencrypted parts. */
    async countUnencryptedEntries(): Promise<number> {
      let n = 0
      for (const id of await db.listEntryIds()) {
        if (needsEncryption(await db.getEntry(id))) n++
      }
      n += (await db.listPages()).filter(pageNeedsEncryption).length
      return n
    },

    /** Encrypts every entry and page that still has plain-text parts. */
    async encryptAllEntries(
      onProgress?: (done: number, total: number) => void,
    ): Promise<MigrationResult> {
      return this.migrateAll(
        'encrypting',
        [needsEncryption, encryptStoredEntry],
        [pageNeedsEncryption, (key, doc) => encryptStoredPage(key, doc, readRawPageAttachment)],
        onProgress,
      )
    },

    /** Decrypts every entry and page, as the first step of turning encryption off. */
    async decryptAllEntries(
      onProgress?: (done: number, total: number) => void,
    ): Promise<MigrationResult> {
      return this.migrateAll(
        'decrypting',
        [hasEncryptedParts, decryptStoredEntry],
        [pageHasEncryptedParts, (key, doc) => decryptStoredPage(key, doc, readRawPageAttachment)],
        onProgress,
      )
    },

    async migrateAll(
      kind: 'encrypting' | 'decrypting',
      [entryPending, convertEntry]: Conversion<Entry>,
      [pagePending, convertPage]: Conversion<StoredPage>,
      onProgress?: (done: number, total: number) => void,
    ): Promise<MigrationResult> {
      const keyring = requireKeyring()
      if (!keyring) throw new Error('Encryption is not enabled')
      migration.value = { kind, done: 0, total: 0 }
      try {
        const result = await migrateEntries(
          entryPending,
          (doc) => convertEntry(keyring, doc),
          keyring,
          (done, total) => {
            migration.value = { kind, done, total }
            onProgress?.(done, total)
          },
        )
        const pages = await migratePages(pagePending, (doc) => convertPage(keyring, doc), keyring)
        result.processed += pages.processed
        result.failed.push(...pages.failed)
        await db.compact()
        throwIfLocked(keyring)
        this.resetIndexState()
        await this.loadEntries()
        await usePagesStore().reloadIfUsed()
        return result
      } finally {
        migration.value = null
      }
    },

    /**
     * Gets entries for a specific month without modifying the store state.
     * Used for populating calendar thumbnails.
     */
    async getEntriesForMonth(year: number, month: number): Promise<Entry[]> {
      const start = new Date(year, month - 1, 1).getTime()
      const end = new Date(year, month, 0, 23, 59, 59, 999).getTime()

      // Use the index to find relevant IDs first for efficiency
      // Check if we have the index loaded, if not, load it
      if (this.entryIndex.length === 0) {
        await this.ensureEntryIndexLoaded()
      }

      const idsInMonth = this.entryIndex
        .filter((e) => e.timestamp >= start && e.timestamp <= end)
        .map((e) => e.id)

      if (idsInMonth.length === 0) return []

      return await Promise.all((await db.getEntriesByIds(idsInMonth)).map(decryptEntry))
    },
  },
})

// Subscribe to database sync changes
db.onSyncChange((change) => {
  const store = useEntriesStore()

  store.sync(change)
})
