// Database service for managing local PouchDB and remote synchronization
import type { LineWidth, TextSize } from '@/types/textLayout'
import { byCount, type TagUse } from '@/utils/tags'
import { isPictureBlocked } from '@/utils/pictureError'
import { audioTypeOf } from '@/utils/audioAttachment'
import { ENTRY_NAMESPACE, MIN_TIMESTAMP } from '@/types'
import type { Entry, SavedPlace } from '../types'
import { PAGE_NAMESPACE, type StoredPage } from '@/types/page'
import { DEVICE_NAMESPACE, type StoredDevice } from '@/types/device'
import type { ImageBlobReduce, ImageBlobReduceEnv } from 'image-blob-reduce'
import PouchDB from 'pouchdb'
import PouchDBFind from 'pouchdb-find'

import { encrypt, decrypt, type PinRecord } from './crypto'
import { addImmichId, readImmichId } from '@/utils/immichMark'
import { uniqueAttachmentName } from '@/utils/uniqueAttachmentName'
import { entryTime, momentOf, newestFirst, type EntryMoment } from '@/utils/entryTime'
import { localDateKey } from '@/utils/localDate'
import type { TimeFormat } from '@/utils/timeFormat'
import type { LockSeasonChoice, LockStyleChoice } from '@/lockscreen/types'
import {
  ENCRYPTION_SETTINGS_ID,
  MISSING_ENCRYPTION,
  OTHER_ENCRYPTION,
  isEncryptionSettings,
  type EncryptionSettings,
} from './e2e'
import type { ImmichAuth } from './immich'
import { uploadTracker } from './uploadTracker'
import type { BiometricEnrollment } from './passkeys'

// Configure PouchDB with plugins
PouchDB.plugin(PouchDBFind)

let pouchdb: PouchDB.Database<Entry>
let remote: PouchDB.Database<Entry> | null = null
let remoteAuth: { username: string; password: string } | null = null
let syncHandler: PouchDB.Replication.Sync<Entry> | null = null
let syncListeners: ((change: PouchDB.Replication.SyncResult<Entry>) => void)[] = []

const isTest = import.meta.env?.VITEST

if (isTest) {
  try {
    const PouchAdapterMemory = (await import('pouchdb-adapter-memory')).default
    PouchDB.plugin(PouchAdapterMemory)
  } catch (e) {
    console.warn('Failed to load PouchDB memory adapter for testing:', e)
  }
}

function onSyncChange(callback: (change: PouchDB.Replication.SyncResult<Entry>) => void) {
  syncListeners.push(callback)
}

function createRemoteDatabase(
  url: string,
  username?: string,
  password?: string,
): PouchDB.Database<Entry> {
  return new PouchDB<Entry>(url, {
    skip_setup: true,
    // Tests sync with a second in-memory database instead of a server
    ...(isTest && !/^https?:/.test(url) ? { adapter: 'memory' } : {}),
    ...(username || password ? { auth: { username, password } } : {}),
  })
}

// Named design documents and indexes
const TIMESTAMP_INDEX = { ddoc: 'idx-timestamp', name: 'timestamp-index' }
const FAVORITE_TIMESTAMP_INDEX = {
  ddoc: 'idx-favorite-timestamp',
  name: 'favorite-timestamp-index',
}
const LOCATION_INDEX = {
  ddoc: 'idx-location',
  name: 'idx-location-v1',
}
const TAGS_TIMESTAMP_INDEX = {
  ddoc: 'idx-tags-timestamp',
  name: 'tags-timestamp-index',
}
const WORDCOUNT_TIMESTAMP_INDEX = {
  ddoc: 'idx-wordcount-timestamp',
  name: 'wordcount-timestamp-index',
}

// Initialize indexes for efficient querying
async function initializeIndexes() {
  try {
    // Index for timeline ordering by timestamp (newest first)
    await pouchdb.createIndex({ index: { ...TIMESTAMP_INDEX, fields: ['timestamp'] } })

    // Compound index for filtering favorites and ordering by timestamp
    await pouchdb.createIndex({
      index: { ...FAVORITE_TIMESTAMP_INDEX, fields: ['favorite', 'timestamp'] },
    })

    // Index for efficiently querying entries with a location
    await pouchdb.createIndex({
      index: {
        fields: ['location.latitude', 'location.longitude'],
        ddoc: LOCATION_INDEX.ddoc,
        name: LOCATION_INDEX.name,
      },
    })

    // Index for tag filtering
    await pouchdb.createIndex({
      index: { ...TAGS_TIMESTAMP_INDEX, fields: ['tags', 'timestamp'] },
    })

    // Index for restricted (locked) entries
    await pouchdb.createIndex({
      index: {
        fields: ['restricted', 'timestamp'],
        name: 'restricted-timestamp-index',
        ddoc: 'idx-restricted-timestamp',
      },
    })

    // Index for word count aggregation (covered query)
    await pouchdb.createIndex({
      index: { ...WORDCOUNT_TIMESTAMP_INDEX, fields: ['wordCount', 'timestamp'] },
    })
  } catch (error) {
    console.error('Error creating PouchDB indexes:', error)
  }
}

// Placeholder for index initialization promise; set in constructor
let indexesReady: Promise<void>

const CONFIG_ID = '_local/config'

// Synced, so a backup made on one device counts on all of them. Holds only a date.
const LAST_BACKUP_ID = 'settings/backup'

// Synced, so entries show the same day on every device. Holds only the name of the zone.
const HOME_TIME_ZONE_ID = 'settings/home-time-zone'

// Unsaved edits kept across a lock or reload. _local docs never replicate, so
// drafts stay on this device. The payload is encrypted if there is a PIN.
const DRAFTS_ID = '_local/drafts'

// The encryption settings this device last knew. Never replicates, so nobody
// on the server can make this device forget that the diary is encrypted.
const KNOWN_ENCRYPTION_ID = '_local/encryption'

// How this device makes backups. Each has its own folder, so this never
// replicates. With encryption on, the backup key in it is encrypted.
const BACKUP_CONFIG_ID = '_local/auto-backup'

// Before PIN v2 the PIN hash lived in this regular (synced) document.
// It is only read to migrate old setups and is deleted afterwards.
const LEGACY_PIN_ID = 'pin'

// The list of listTaggedEntries, kept on this device only. It holds nothing
// but what the stored entries show too, so with encryption no name of a tag.
const TAGGED_ID = '_local/tagged-entries'
const TAGGED_VERSION = 2
/** Entries read at once, so a large diary doesn't have to fit into memory */
const TAGGED_BATCH = 500
/** Fewer changes than this are quicker to read again than to save */
const TAGGED_SAVE_FROM = 50

export interface TaggedEntry {
  id: string
  timestamp: number
  utcOffset?: number
  timezone?: string
  tags: string[]
  restricted: boolean
}

interface TaggedList {
  /** Belongs to this database, not to one that was reset */
  db: PouchDB.Database<Entry>
  /** Up to which change the list is complete */
  seq: number | string
  entries: Map<string, TaggedEntry>
  /** Changes not saved yet */
  unsaved: number
}

type TaggedDoc = { version: number; seq: number | string; entries: TaggedEntry[] }

let taggedList: TaggedList | null = null
let taggedRun: Promise<unknown> = Promise.resolve()

const INDEX_LIMIT = 1000000

/** Clocks on earth are up to 26 hours apart */
const MAX_CLOCK_DIFFERENCE = 26 * 60 * 60 * 1000

export type SyncComparison = {
  local: number
  remote: number
  /** On this device but not on the server */
  onlyLocal: string[]
  /** On the server but not on this device */
  onlyRemote: string[]
  /** On both, but with a different current revision */
  differentRev: string[]
}

/** Compares two lists of document ids and current revisions, without design docs. */
export function compareDocLists(
  localRows: { id: string; rev: string }[],
  remoteRows: { id: string; rev: string }[],
): SyncComparison {
  const toMap = (rows: { id: string; rev: string }[]) =>
    new Map(rows.filter((r) => !r.id.startsWith('_design/')).map((r) => [r.id, r.rev]))
  const local = toMap(localRows)
  const server = toMap(remoteRows)
  const onlyLocal: string[] = []
  const differentRev: string[] = []
  for (const [id, rev] of local) {
    const remoteRev = server.get(id)
    if (remoteRev === undefined) onlyLocal.push(id)
    else if (remoteRev !== rev) differentRev.push(id)
  }
  const onlyRemote = [...server.keys()].filter((id) => !local.has(id))
  return { local: local.size, remote: server.size, onlyLocal, onlyRemote, differentRev }
}

type ConfigDoc = {
  _id: string
  _rev?: string
  remoteUrl?: string
  remoteAuth?: string
  /** Immich address and API key, encrypted with the PIN key */
  immichAuth?: string
  lockTimeout?: number
  typewriterMode?: boolean
  dailyPromptDismissedOn?: string
  immichFirst?: boolean
  maps?: boolean
  placeNames?: boolean
  immichSuggest?: boolean
  syncEnabled?: boolean
  timelineViewMode?: 'list' | 'cards'
  lastUnlockDate?: string
  biometricCredentialId?: string
  biometricPrfSalt?: string
  biometricIv?: string
  biometricWrappedPin?: string
  /** @deprecated plaintext PIN from the old biometric unlock; only read to purge it */
  biometricPin?: string
  // Stored in the _local config doc so the PIN never replicates to CouchDB.
  pinRecord?: PinRecord
  font?: string
  textSize?: TextSize
  lineWidth?: LineWidth

  language?: string
  timeFormat?: TimeFormat
  lockStyle?: LockStyleChoice
  lockSeason?: LockSeasonChoice
  localWrappedMasterKey?: string
  // Per device for now: kept out of sync so home coordinates never reach
  // CouchDB in plaintext.
  savedPlaces?: SavedPlace[]
}

/** What the PIN key protects; null deletes a value, undefined keeps it. */
export interface WrappedSecrets {
  remoteAuth?: string | null
  immichAuth?: string | null
  localWrappedMasterKey?: string | null
}

type EncryptionSettingsDoc = EncryptionSettings & { _id: string; _rev?: string }

/** 'manual': only when the user asks for one */
export type BackupInterval = 'day' | 'week' | 'month' | 'manual'

export type BackupConfig = {
  /** In the names of this device's files, as devices may share a folder */
  device: string
  /** Name of the folder, to show it; null if none was chosen */
  folder: string | null
  every: BackupInterval
  /** Everything up to this change is in the last backup in the folder */
  seq: number | string
  lastAt: number | null
  /** A file being written; if it is still here later, it was never finished */
  unfinished?: string
}

type LastBackupDoc = { _id: string; _rev?: string; at: number }

type LegacyPinDoc = {
  _id: string
  _rev?: string
  pinHash: string
}

function isEntryDoc(doc: PouchDB.Core.Document<Entry> | undefined): doc is Entry {
  if (!doc || !doc._id.startsWith(ENTRY_NAMESPACE)) return false
  return true
}

/** PouchDB in Node (tests) stores Buffers, browsers store Blobs. */
async function storable(data: Blob): Promise<Blob> {
  if (isTest && data instanceof Blob) {
    return Buffer.from(await data.arrayBuffer()) as unknown as Blob
  }
  return data
}

async function getConfigDoc(): Promise<ConfigDoc> {
  try {
    return await pouchdb.get<ConfigDoc>(CONFIG_ID)
  } catch (e: unknown) {
    if ((e as { status?: number }).status === 404) {
      return { _id: CONFIG_ID }
    }
    throw e
  }
}

async function getLegacyPinDoc(): Promise<LegacyPinDoc | null> {
  try {
    return await pouchdb.get<LegacyPinDoc>(LEGACY_PIN_ID)
  } catch (e: unknown) {
    if ((e as { status?: number }).status === 404) {
      return null
    }
    throw e
  }
}

type SyncStatusCallback = (status: string, error?: string) => void

const RECONNECT_MS = 5000
const MAX_RECONNECT_MS = 5 * 60 * 1000
let reconnectTimer: ReturnType<typeof setTimeout> | undefined
let reconnects = 0
/** Tries at once instead of waiting for the timer; set while the server is out of reach */
let reconnectNow: (() => void) | null = null

/**
 * Whether trying again later may help: there is no connection, or the server
 * is down. Anything it refused is final. Above all a login, because CouchDB
 * locks the account after a few failed ones.
 */
export function isTemporarySyncError(err: { status?: number }): boolean {
  return !err?.status || err.status >= 500
}

/** PouchDB's info() doesn't fail when the server answers with an error, such as a refused login. */
function throwIfRefused(info: unknown): void {
  const { error, reason } = info as { error?: string; reason?: string }
  if (!error) return
  const status = { unauthorized: 401, forbidden: 403, not_found: 404 }[error] ?? 500
  throw { status, reason: reason || error }
}

type SettingsDoc = PouchDB.Core.ExistingDocument<EncryptionSettings> &
  PouchDB.Core.RevisionIdMeta & { _revisions?: { start: number; ids: string[] } }

/**
 * The encryption settings on both sides, only read. Throws if both have keys
 * that have nothing to do with each other. Sync would keep only one of them, on
 * every device.
 */
async function compareEncryption(server: PouchDB.Database<Entry>) {
  const load = async (source: PouchDB.Database<Entry>) => {
    try {
      return (await source.get(ENCRYPTION_SETTINGS_ID, { revs: true })) as unknown as SettingsDoc
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }
  const theirs = await load(server)
  if (!isEncryptionSettings(theirs)) return { ours: null, theirs: null }
  const ours = await load(pouchdb)
  if (isEncryptionSettings(ours) && ours.keyId !== theirs.keyId) {
    // Encryption that was turned off and on again has new keys as well, but
    // then one side's version is an earlier one of the other's
    const revs = (doc: SettingsDoc) =>
      (doc._revisions?.ids ?? []).map((id, i) => `${doc._revisions!.start - i}-${id}`)
    if (!revs(theirs).includes(ours._rev) && !revs(ours).includes(theirs._rev)) {
      throw { status: 409, reason: OTHER_ENCRYPTION }
    }
  }
  return { ours, theirs }
}

/**
 * Brings the encryption settings from the server before anything else syncs.
 * Sync fetches documents in the order they were changed, with their pictures,
 * so they could come last. Until then this device would take the diary for an
 * unencrypted one: upload readable entries, or make keys of its own.
 *
 * Returns those of the server.
 */
async function fetchEncryptionSettings(server: PouchDB.Database<Entry>): Promise<Entry | null> {
  const { ours, theirs } = await compareEncryption(server)
  if (!theirs) return null
  if (ours?._rev !== theirs._rev) {
    await pouchdb.bulkDocs([theirs as unknown as Entry], { new_edits: false })
  }
  return theirs as unknown as Entry
}

function setupSync(url: string, username: string, password: string, statusCb: SyncStatusCallback) {
  stopSync()
  const server = createRemoteDatabase(url, username, password)
  remote = server
  remoteAuth = username || password ? { username, password } : null
  // False once sync was stopped or started anew while this was waiting
  const isCurrent = () => remote === server

  const fail = (err: unknown) => {
    if (!isCurrent()) return
    console.error('Error syncing pouchdb:', err)
    const e = err as { status?: number; reason?: string; message?: string }
    const message = e?.reason || e?.message
    const attempt = reconnects
    stopSync()
    if (!isTemporarySyncError(e)) {
      statusCb(e.status === 401 ? 'auth failed' : 'error', message)
      return
    }
    reconnectNow = () => {
      setupSync(url, username, password, statusCb)
      reconnects = attempt + 1
    }
    reconnectTimer = setTimeout(
      reconnectNow,
      Math.min(RECONNECT_MS * 2 ** attempt, MAX_RECONNECT_MS),
    )
    statusCb('offline', message)
  }

  server
    .info()
    .then(async (info) => {
      if (!isCurrent()) return
      throwIfRefused(info)
      const settings = await fetchEncryptionSettings(server)
      if (settings) {
        // Also if it was here already: a sync that is interrupted right after
        // storing documents doesn't report them, and neither does the next one
        const change = { direction: 'pull', change: { docs: [settings] } }
        syncListeners.forEach((listener) =>
          listener(change as unknown as PouchDB.Replication.SyncResult<Entry>),
        )
      }
      const { upTo } = await uploadTracker.prepare(pouchdb, url)
      if (!isCurrent()) return
      statusCb('connected')
      syncHandler = pouchdb
        .sync(server, { live: true, retry: true })
        .on('change', function (change) {
          const result = change.change as { doc_write_failures?: number; errors?: unknown[] }
          if (result?.doc_write_failures) {
            console.warn(
              `Sync: ${result.doc_write_failures} documents were rejected (${change.direction})`,
              result.errors,
            )
          }
          const docs = change.change?.docs || []
          if (change.direction === 'pull') uploadTracker.receive(docs)
          const hasEntry = docs.some((d) => d._id !== LEGACY_PIN_ID)
          if (hasEntry) {
            syncListeners.forEach((listener) => listener(change))
          }
        })
        .on('paused', function (err) {
          if (err) {
            fail(err)
          } else if (isCurrent()) {
            reconnects = 0
            statusCb('paused')
          }
        })
        .on('active', function () {
          if (isCurrent()) statusCb('active')
        })
        .on('error', fail)
      uploadTracker.follow(pouchdb, syncHandler, url, upTo, isCurrent)
    })
    .catch(fail)
}

function stopSync() {
  clearTimeout(reconnectTimer)
  reconnectNow = null
  reconnects = 0
  if (syncHandler) {
    syncHandler.cancel()
    syncHandler = null
  }
  remote = null
  remoteAuth = null
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => reconnectNow?.())
}

let reducer: ImageBlobReduce | null = null
async function getReducer(): Promise<ImageBlobReduce> {
  if (!reducer) {
    const imageBlobReduce = (await import('image-blob-reduce')).default
    const instance = imageBlobReduce()
    instance._create_blob = (env: ImageBlobReduceEnv): Promise<ImageBlobReduceEnv> =>
      instance.pica.toBlob(env.out_canvas!, 'image/jpeg', 0.65).then((blob: Blob) => {
        env.out_blob = blob
        return env
      })
    reducer = instance
  }
  return reducer
}

const MAX_PICTURE_SIZE = 1600

async function reducePicture(file: Blob): Promise<Blob> {
  const reduce = await getReducer()
  try {
    return await reduce.toBlob(file, { max: MAX_PICTURE_SIZE })
  } catch (e) {
    // Browsers that protect against fingerprinting change the pixels a page
    // reads, and the library then refuses to work. A little noise can't be
    // seen, so let the browser do it, unless it would hand out something else.
    if (!isPictureBlocked(e) || !readsPixelsAlmostRight()) throw e
    return reduceInBrowser(file)
  }
}

/** False if the browser replaces what a page reads from a canvas, as Firefox can. */
function readsPixelsAlmostRight(): boolean {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const context = canvas.getContext('2d')
  if (!context) return false
  context.fillStyle = 'rgb(60, 120, 180)'
  context.fillRect(0, 0, 16, 16)
  const color = [60, 120, 180, 255]
  return context
    .getImageData(0, 0, 16, 16)
    .data.every((value, i) => Math.abs(value - color[i % 4]) <= 4)
}

async function reduceInBrowser(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_PICTURE_SIZE / Math.max(picture.width, picture.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(picture.width * scale)
    canvas.height = Math.round(picture.height * scale)
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(picture, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Failed to reduce the picture'))),
        'image/jpeg',
        0.65,
      ),
    )
  } finally {
    picture.close()
  }
}

async function readTaggedList(): Promise<TaggedList> {
  const list: TaggedList = { db: pouchdb, seq: 0, entries: new Map(), unsaved: 0 }
  try {
    const doc = await pouchdb.get<TaggedDoc>(TAGGED_ID)
    if (doc.version === TAGGED_VERSION) {
      list.seq = doc.seq
      list.entries = new Map(doc.entries.map((e) => [e.id, e]))
    }
  } catch (e) {
    if ((e as { status?: number }).status !== 404) console.error('Failed to read tagged entries', e)
  }
  return list
}

async function saveTaggedList(list: TaggedList): Promise<void> {
  const db = list.db as unknown as PouchDB.Database<TaggedDoc>
  try {
    const rev = await db.get(TAGGED_ID).then(
      (doc) => doc._rev,
      () => undefined,
    )
    await db.put({
      _id: TAGGED_ID,
      _rev: rev,
      version: TAGGED_VERSION,
      seq: list.seq,
      entries: [...list.entries.values()],
    })
    list.unsaved = 0
  } catch (e) {
    // Another tab may have saved its own. The next start just reads more entries.
    console.warn('Failed to save tagged entries', e)
  }
}

/** Brings the list up to date. Must not run twice at the same time. */
async function updateTaggedList(): Promise<TaggedList> {
  if (taggedList?.db !== pouchdb) taggedList = await readTaggedList()
  const list = taggedList
  for (;;) {
    const { results, last_seq } = await list.db.changes({
      since: list.seq,
      limit: TAGGED_BATCH,
      include_docs: true,
    })
    for (const { id, doc, deleted } of results) {
      if (!id.startsWith(ENTRY_NAMESPACE)) continue
      list.unsaved++
      if (!deleted && doc && doc.tags?.length && doc.timestamp >= MIN_TIMESTAMP) {
        const { tags, restricted } = doc
        list.entries.set(id, { id, ...momentOf(doc), tags, restricted: !!restricted })
      } else {
        list.entries.delete(id)
      }
    }
    list.seq = last_seq
    if (results.length < TAGGED_BATCH) break
  }
  if (list.unsaved >= TAGGED_SAVE_FROM) await saveTaggedList(list)
  return list
}

/** Drops the list, which is then built again from the entries. */
async function forgetTaggedList(): Promise<void> {
  taggedList = null
  try {
    await pouchdb.remove(await pouchdb.get(TAGGED_ID))
  } catch (e) {
    if ((e as { status?: number }).status !== 404) throw e
  }
}

export class GedankenbuchDatabase {
  name: string
  readonly lastBackupId = LAST_BACKUP_ID
  readonly homeTimeZoneId = HOME_TIME_ZONE_ID

  onSyncChange(callback: (change: PouchDB.Replication.SyncResult<Entry>) => void) {
    onSyncChange(callback)
  }

  constructor(name: string) {
    this.name = name
    pouchdb = new PouchDB<Entry>(name, isTest ? { adapter: 'memory' } : {})
    indexesReady = initializeIndexes()
  }

  async info() {
    return await pouchdb.info()
  }

  /** Number of design (index) documents, which the counts must leave out. */
  /**
   * Counts this device's documents without index (design) documents. The
   * browser adapter's info().doc_count can't be used: it doesn't count new
   * documents that arrive with attachments, so it stays low after a sync.
   */
  async countLocalDocs(): Promise<number> {
    const res = await pouchdb.allDocs()
    return res.rows.filter((r) => !r.id.startsWith('_design/')).length
  }

  async countDesignDocs(target: 'local' | 'remote'): Promise<number> {
    const source = target === 'local' ? pouchdb : remote
    if (!source) return 0
    const res = await source.allDocs({ startkey: '_design/', endkey: '_design/\uffff' })
    return res.rows.length
  }

  /**
   * Compares every document on this device with the sync server by id and
   * current revision. Index (design) documents are left out: they are
   * built on each device, and the server may refuse them for non-admin
   * users. Only works while sync is connected.
   */
  async compareWithRemote(): Promise<SyncComparison> {
    if (!remote) throw new Error('Sync is not connected')
    const list = async (source: PouchDB.Database<Entry>) =>
      (await source.allDocs()).rows.map((r) => ({ id: r.id, rev: r.value.rev }))
    const [local, server] = await Promise.all([list(pouchdb), list(remote)])
    return compareDocLists(local, server)
  }

  async getRemoteInfo(
    url: string,
    username?: string,
    password?: string,
  ): Promise<PouchDB.Core.DatabaseInfo> {
    const canReuseRemote =
      remote &&
      remote.name === url &&
      (((username || password) &&
        remoteAuth?.username === username &&
        remoteAuth?.password === password) ||
        (!username && !password && !remoteAuth))

    const remoteDb =
      canReuseRemote && remote ? remote : createRemoteDatabase(url, username, password)
    return await remoteDb.info()
  }

  // Get a page of entries sorted by timestamp (newest first) using efficient indexing
  async getEntriesPageByTimestamp(
    limit: number,
    startTimestamp?: number,
    favoritesOnly = false,
  ): Promise<{
    entries: Entry[]
    lastTimestamp?: number
    hasMore: boolean
  }> {
    await indexesReady
    let result

    if (favoritesOnly) {
      // For favorites-only queries, use the compound index
      const selector: { favorite: boolean; timestamp?: { $lt: number } } = { favorite: true }
      if (startTimestamp !== undefined) {
        selector.timestamp = { $lt: startTimestamp }
      }

      result = await pouchdb.find({
        selector,
        sort: [{ favorite: 'desc' }, { timestamp: 'desc' }],
        limit: limit + 1, // Get one extra to check if there are more
      })
    } else {
      // For general queries, use the timestamp index
      const selector: { timestamp?: { $lt: number } } = {}
      if (startTimestamp !== undefined) {
        selector.timestamp = { $lt: startTimestamp }
      }

      result = await pouchdb.find({
        selector,
        sort: [{ timestamp: 'desc' }],
        limit: limit + 1, // Get one extra to check if there are more
      })
    }

    const entries = result.docs.filter(isEntryDoc)
    const hasMore = entries.length >= limit
    const resultEntries = hasMore ? entries.slice(0, limit) : entries
    const lastTimestamp =
      resultEntries.length > 0 ? resultEntries[resultEntries.length - 1].timestamp : undefined

    return {
      entries: resultEntries,
      lastTimestamp,
      hasMore,
    }
  }

  async getEntriesPageAfterTimestamp(
    limit: number,
    startTimestamp: number,
    favoritesOnly = false,
  ): Promise<{ entries: Entry[]; firstTimestamp?: number; hasMore: boolean }> {
    await indexesReady

    const selector: Array<Record<string, unknown>> = []
    selector.push(
      {
        timestamp: { $gt: startTimestamp },
      },
      {
        timestamp: { $lt: startTimestamp + 3600000 * 24 * 40 },
      },
    )

    if (favoritesOnly) {
      selector.push({ favorite: true })
    }

    const result = await pouchdb.find({
      selector: { $and: selector },
      sort: [{ timestamp: 'desc' }],
      limit: limit + 1,
    })

    const entries = result.docs.filter(isEntryDoc)
    const hasMore = true // entries.length >= limit
    const resultEntries = hasMore ? entries.slice(0, limit) : entries
    const firstTimestamp = resultEntries[0]?.timestamp
    return { entries: resultEntries, firstTimestamp, hasMore }
  }

  async getEntriesByTags(
    tags: string[],
    limit: number,
    startTimestamp?: number,
    favoritesOnly = false,
  ): Promise<{ entries: Entry[]; lastTimestamp?: number; hasMore: boolean }> {
    await indexesReady
    const selector: Record<string, unknown> = { tags: { $all: tags } }
    if (startTimestamp !== undefined) {
      selector.timestamp = { $lt: startTimestamp }
    }
    const result = await pouchdb.find({
      selector,
      sort: [{ tags: 'asc' }, { timestamp: 'desc' }],
      limit: limit + 1,
    })
    let entries = result.docs.filter(isEntryDoc)
    if (favoritesOnly) {
      entries = entries.filter((e) => e.favorite)
    }
    entries.sort((a, b) => b.timestamp - a.timestamp)
    const hasMore = entries.length >= limit
    const resultEntries = hasMore ? entries.slice(0, limit) : entries
    const lastTimestamp =
      resultEntries.length > 0 ? resultEntries[resultEntries.length - 1].timestamp : undefined
    return { entries: resultEntries, lastTimestamp, hasMore }
  }

  async getEntriesByTagsAfterTimestamp(
    tags: string[],
    limit: number,
    startTimestamp: number,
    favoritesOnly = false,
  ): Promise<{ entries: Entry[]; firstTimestamp?: number; hasMore: boolean }> {
    await indexesReady
    const selector: Record<string, unknown> = {
      tags: { $all: tags },
      timestamp: { $gt: startTimestamp },
    }
    const result = await pouchdb.find({
      selector,
      sort: [{ tags: 'asc' }, { timestamp: 'desc' }],
      limit: limit + 1,
    })
    let entries = result.docs.filter(isEntryDoc)
    if (favoritesOnly) {
      entries = entries.filter((e) => e.favorite)
    }
    const hasMore = entries.length >= limit
    const resultEntries = hasMore ? entries.slice(0, limit) : entries
    const firstTimestamp = resultEntries[0]?.timestamp
    return { entries: resultEntries, firstTimestamp, hasMore }
  }

  /** Entries whose own clock (see `entryDate`) showed a time between two local ones, newest first. */
  async getEntriesBetweenTimestamps(
    start: number,
    end: number,
    favoritesOnly = false,
  ): Promise<Entry[]> {
    await indexesReady
    const selector: Record<string, unknown> = {
      timestamp: { $gte: start - MAX_CLOCK_DIFFERENCE, $lte: end + MAX_CLOCK_DIFFERENCE },
    }
    if (favoritesOnly) selector.favorite = true
    const result = await pouchdb.find({
      selector,
      sort: [{ timestamp: 'desc' }],
    })
    return result.docs
      .filter(isEntryDoc)
      .filter((doc) => entryTime(doc) >= start && entryTime(doc) <= end)
      .sort(newestFirst)
  }

  // Get entries efficiently filtered by favorites
  async getEntriesByFavorite(favorite: boolean, limit?: number): Promise<Entry[]> {
    await indexesReady
    const result = await pouchdb.find({
      selector: { favorite },
      sort: [{ favorite: 'desc' }, { timestamp: 'desc' }],
      ...(limit && { limit }),
    })
    return result.docs.filter(isEntryDoc)
  }

  // Get entry index sorted by timestamp (newest first)
  async getEntryIndex(
    favoritesOnly = false,
    lockedOnly = false,
    filterTags: string[] = [],
    limit = INDEX_LIMIT,
    lastTimestamp?: number,
  ): Promise<({ id: string } & EntryMoment)[]> {
    await indexesReady
    const selector: Record<string, unknown> = {
      timestamp: lastTimestamp !== undefined ? { $lt: lastTimestamp } : { $gte: MIN_TIMESTAMP },
    }
    if (favoritesOnly) {
      selector.favorite = true
    }
    if (lockedOnly) {
      selector.restricted = true
    }
    if (filterTags.length > 0) {
      selector.tags = { $all: filterTags }
    }

    const sort: Array<Record<string, 'asc' | 'desc'>> = [{ timestamp: 'desc' }]
    if (favoritesOnly) {
      sort.unshift({ favorite: 'desc' })
    }

    const findOptions: PouchDB.Find.FindRequest<Entry> = {
      selector,
      fields: ['_id', 'timestamp', 'utcOffset', 'timezone'],
      sort,
      use_index: favoritesOnly
        ? [FAVORITE_TIMESTAMP_INDEX.ddoc, FAVORITE_TIMESTAMP_INDEX.name]
        : undefined,
      limit,
    }

    const result = await pouchdb.find(findOptions)

    return result.docs.filter(isEntryDoc).map((doc) => ({ id: doc._id, ...momentOf(doc) }))
  }

  /** Entries marked as milestones, newest first. */
  async getMilestones(): Promise<Entry[]> {
    await indexesReady
    const index = { ddoc: 'idx-milestone-timestamp', name: 'milestone-timestamp-index' }
    // Only created when the life view needs it: building it reads the whole diary
    await pouchdb.createIndex({ index: { ...index, fields: ['milestone', 'timestamp'] } })
    const result = await pouchdb.find({
      selector: { milestone: true, timestamp: { $gte: MIN_TIMESTAMP } },
      sort: [{ milestone: 'desc' }, { timestamp: 'desc' }],
      use_index: [index.ddoc, index.name],
      limit: INDEX_LIMIT,
    })
    return result.docs.filter(isEntryDoc)
  }

  // Get entries by their IDs
  // Returns entries in the same order as the provided IDs array
  async getEntriesByIds(ids: string[]): Promise<Entry[]> {
    if (ids.length === 0) return []
    const result = await pouchdb.allDocs({
      keys: ids,
      include_docs: true,
    })
    return result.rows
      .filter((row) => 'doc' in row && row.doc != null)
      .map((row) => (row as { doc: Entry }).doc)
  }

  // Efficiently check if there are any entries
  async hasEntries(): Promise<boolean> {
    const result = await pouchdb.allDocs({
      limit: 1,
      startkey: ENTRY_NAMESPACE,
      endkey: ENTRY_NAMESPACE + '\uffff',
    })
    return result.rows.length > 0
  }

  /** How many entries there are apart from `except`. Stops counting at `max`. */
  async countEntries(except: string[], max: number): Promise<number> {
    const result = await pouchdb.allDocs({
      limit: except.length + max,
      startkey: ENTRY_NAMESPACE,
      endkey: ENTRY_NAMESPACE + '\uffff',
    })
    const ignored = new Set(except)
    return Math.min(max, result.rows.filter((row) => !ignored.has(row.id)).length)
  }

  /** Whether any entry here is encrypted. Reads all of them if none is. */
  async hasEncryptedEntries(): Promise<boolean> {
    const result = await pouchdb.find({
      selector: { isEncrypted: true },
      fields: ['_id'],
      limit: 1,
    })
    return result.docs.length > 0
  }

  // Get all entries that have a valid location
  // Also returns all encrypted entries as we can't check their location without decrypting
  async getEntriesWithLocation(): Promise<Entry[]> {
    await indexesReady
    const [locations, encrypted] = await Promise.all([
      pouchdb.find({
        selector: {
          'location.latitude': { $exists: true },
          'location.longitude': { $exists: true },
        },
        limit: INDEX_LIMIT,
        use_index: [LOCATION_INDEX.ddoc, LOCATION_INDEX.name],
      }),
      // We also need all encrypted entries to check if they have a location after decryption
      pouchdb.find({
        selector: {
          isEncrypted: true,
        },
        limit: INDEX_LIMIT,
        // No index for isEncrypted yet, but timestamp index might help if used?
        // Or we should add an index for isEncrypted if this is slow.
        // For now, let's rely on map view being "a little slower" as per user request.
        // Actually, without an index, PouchDB might warn.
      }),
    ])

    const combinemap = new Map<string, Entry>()
    locations.docs.forEach((doc) => combinemap.set(doc._id, doc as Entry))
    encrypted.docs.forEach((doc) => combinemap.set(doc._id, doc as Entry))

    return Array.from(combinemap.values()).filter(isEntryDoc)
  }

  // Get all distinct entry dates sorted by date (newest first)
  async getAllDates(): Promise<string[]> {
    await indexesReady
    const result = await pouchdb.find({
      selector: { timestamp: { $gte: MIN_TIMESTAMP } },
      fields: ['timestamp', 'utcOffset', 'timezone'],
      sort: [{ timestamp: 'desc' }],
      use_index: [TIMESTAMP_INDEX.ddoc, TIMESTAMP_INDEX.name],
      limit: INDEX_LIMIT,
    })
    const dates = new Set(
      result.docs
        .filter((doc) => typeof doc.timestamp === 'number')
        .map((doc) => localDateKey(entryTime(doc))),
    )
    return Array.from(dates).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())
  }

  /**
   * Whether this device holds entries with something in them. "Start
   * journaling" leaves a blank entry behind, so a few blank ones don't count.
   */
  async hasWrittenEntries(): Promise<boolean> {
    await indexesReady
    const sample = 5
    const result = await pouchdb.find({
      selector: { timestamp: { $gte: MIN_TIMESTAMP } },
      use_index: [TIMESTAMP_INDEX.ddoc, TIMESTAMP_INDEX.name],
      limit: sample,
    })
    const entries = result.docs as Entry[]
    return (
      entries.length === sample ||
      entries.some(
        (e) =>
          !!e.isEncrypted ||
          !!e.title?.trim() ||
          !!e.content?.replace(/<[^>]*>/g, '').trim() ||
          Object.keys(e._attachments ?? {}).length > 0,
      )
    )
  }

  /**
   * All distinct tags with their use, the most used first. Encrypted entries store keyed tag tokens, so
   * `openTags` must be given to read their names; for each token only the
   * first entry that has it is decrypted.
   */
  async getAllTags(openTags?: (doc: Entry) => Promise<string[]>): Promise<TagUse[]> {
    await indexesReady
    const result = await pouchdb.find({
      selector: { tags: { $nin: [] }, timestamp: { $gte: MIN_TIMESTAMP } },
      fields: ['_id', 'timestamp', 'tags', 'isEncrypted', 'encryptedTags'],
      use_index: TAGS_TIMESTAMP_INDEX.ddoc,
      limit: INDEX_LIMIT,
    })
    const uses = new Map<string, TagUse>()
    const count = (name: string, { timestamp }: Entry) => {
      const use = uses.get(name)
      if (!use) uses.set(name, { name, count: 1, latest: timestamp })
      else {
        use.count++
        use.latest = Math.max(use.latest, timestamp)
      }
    }
    const nameOfToken = new Map<string, string>()
    for (const doc of result.docs as Entry[]) {
      const docTags = (doc.tags ?? []).filter((tt: string) => tt !== '')
      if (!doc.isEncrypted) {
        docTags.forEach((name) => count(name, doc))
        continue
      }
      if (!openTags) continue
      try {
        if (!docTags.every((t) => nameOfToken.has(t))) {
          // Names and tokens are stored in the same order
          const names = await openTags(doc)
          names.forEach((name, i) => {
            if (docTags[i] !== undefined) nameOfToken.set(docTags[i], name)
          })
        }
        docTags.forEach((t) => {
          const name = nameOfToken.get(t)
          if (name !== undefined) count(name, doc)
        })
      } catch (e) {
        console.error('Failed to read tags of entry', doc._id, e)
      }
    }
    return [...uses.values()].sort(byCount)
  }

  /** Ids of all entries, oldest first. */
  async listEntryIds(): Promise<string[]> {
    const result = await pouchdb.allDocs({
      startkey: ENTRY_NAMESPACE,
      endkey: ENTRY_NAMESPACE + '\uffff',
    })
    return result.rows.map((r) => r.id)
  }

  /** Id and current revision of all entries, oldest first, without reading them. */
  async listEntryRevs(): Promise<{ id: string; rev: string }[]> {
    const result = await pouchdb.allDocs({
      startkey: ENTRY_NAMESPACE,
      endkey: ENTRY_NAMESPACE + '\uffff',
    })
    return result.rows.map((r) => ({ id: r.id, rev: r.value.rev }))
  }

  /**
   * Id, time (as `entryTime`) and locked flag of every entry, oldest first. These fields are readable without the diary keys.
   */
  async listEntryHeads(): Promise<{ id: string; timestamp: number; restricted: boolean }[]> {
    const heads = []
    const ids = await this.listEntryIds()
    for (let i = 0; i < ids.length; i += 200) {
      for (const doc of await this.getEntriesByIds(ids.slice(i, i + 200))) {
        heads.push({
          id: doc._id,
          timestamp: entryTime({
            ...momentOf(doc),
            timestamp: doc.timestamp ?? new Date(doc.date).getTime(),
          }),
          restricted: !!doc.restricted,
        })
      }
    }
    return heads.sort((a, b) => a.timestamp - b.timestamp)
  }

  /**
   * Replaces a stored entry as a whole, attachments included: stubs in
   * `doc._attachments` are kept, entries with data are written, and
   * attachments left out are removed. Returns the new revision.
   */
  async replaceEntryDoc(doc: Entry): Promise<string> {
    for (const att of Object.values(doc._attachments ?? {})) {
      if (att.data) att.data = await storable(att.data)
    }
    const res = await pouchdb.put(doc)
    return res.rev
  }

  async getAllEntryWordCounts(): Promise<(EntryMoment & { wordCount: number })[]> {
    await indexesReady
    const result = await pouchdb.find({
      selector: {
        wordCount: { $exists: true },
        timestamp: { $gte: MIN_TIMESTAMP },
      },
      fields: ['wordCount', 'timestamp', 'utcOffset', 'timezone'],
      limit: INDEX_LIMIT,
      use_index: [WORDCOUNT_TIMESTAMP_INDEX.ddoc, WORDCOUNT_TIMESTAMP_INDEX.name],
    })
    return result.docs.map((doc) => ({
      ...momentOf(doc),
      wordCount: (doc as unknown as { wordCount: number }).wordCount || 0,
    }))
  }

  async getEntryByTimestamp(timestamp: number): Promise<Entry | null> {
    await indexesReady
    const result = await pouchdb.find({
      selector: { timestamp },
      use_index: [TIMESTAMP_INDEX.ddoc, TIMESTAMP_INDEX.name],
      limit: 1,
    })
    const doc = result.docs[0] as Entry | undefined
    return doc || null
  }

  async getEntry(id: string): Promise<Entry> {
    const doc = await pouchdb.get(id)
    if (!isEntryDoc(doc)) {
      throw new Error('Document is not an entry')
    }
    return doc
  }

  // Add a new entry
  // Returns the new revision; callers need it to update the entry later
  async addEntry(entry: Partial<Entry>): Promise<string> {
    const res = await pouchdb.put(entry as Entry)
    return res.rev
  }

  // Update an existing entry
  async updateEntry(id: string, changes: Partial<Entry>): Promise<Entry> {
    const doc = await pouchdb.get(id, { conflicts: true })
    if (!isEntryDoc(doc)) {
      throw new Error('Document is not an entry')
    }
    const newDoc = { ...doc, ...changes } as Entry
    await pouchdb.put(newDoc, { force: true })
    const updated = await pouchdb.get(id, { conflicts: true })
    if (!isEntryDoc(updated)) {
      throw new Error('Document is not an entry')
    }
    return updated
  }

  // Optimize database storage and remove old revisions
  async compact(): Promise<void> {
    try {
      if (remote) {
        // If syncing, we should be careful. But manual compaction is generally safe.
        // It mostly affects local disk usage.
      }
      await pouchdb.compact()
      // After a change of the encryption it may still have the old form of the tags
      const run = taggedRun.then(forgetTaggedList, forgetTaggedList)
      taggedRun = run
      await run
    } catch (e) {
      console.error('DB compaction failed', e)
      throw e
    }
  }

  // Delete an entry
  async deleteEntry(id: string): Promise<void> {
    const doc = await pouchdb.get(id)
    if (isEntryDoc(doc)) {
      await pouchdb.remove(doc)
    }
  }

  /**
   * Deletes entries that are still at the given revisions. Returns the ids of
   * those that aren't, or that couldn't be deleted.
   */
  async deleteEntryRevisions(entries: { id: string; rev: string }[]): Promise<string[]> {
    const results = await pouchdb.bulkDocs(
      entries.map(({ id, rev }) => ({ _id: id, _rev: rev, _deleted: true }) as unknown as Entry),
    )
    // Failures have no id everywhere, but the order is that of the entries
    return entries.filter((_, i) => !('ok' in results[i] && results[i].ok)).map(({ id }) => id)
  }

  /**
   * Id, time and stored tags of every tagged entry. Tags are keyed tokens
   * where the entry is encrypted. Reading them from the entries takes long in
   * a large diary, so the list is kept, and each call only reads the entries
   * that changed since the last one, on this device or another.
   */
  async listTaggedEntries(): Promise<TaggedEntry[]> {
    const run = taggedRun.then(updateTaggedList, updateTaggedList)
    taggedRun = run
    return [...(await run).entries.values()]
  }

  // Pages: undated documents about a person, a journey and so on. They have
  // their own id prefix because everything that lists entries needs a date.

  async listPages(): Promise<StoredPage[]> {
    const pages = pouchdb as unknown as PouchDB.Database<StoredPage>
    const result = await pages.allDocs({
      startkey: PAGE_NAMESPACE,
      endkey: PAGE_NAMESPACE + '\uffff',
      include_docs: true,
    })
    return result.rows.map((r) => r.doc!)
  }

  async getPage(id: string): Promise<StoredPage> {
    if (!id.startsWith(PAGE_NAMESPACE)) throw new Error('Document is not a page')
    return await (pouchdb as unknown as PouchDB.Database<StoredPage>).get(id)
  }

  /**
   * Stores a page as a whole: attachments left out of `_attachments` are
   * removed. Fails with a conflict if `_rev` is not the current revision.
   */
  async putPage(doc: StoredPage): Promise<string> {
    if (!doc._id.startsWith(PAGE_NAMESPACE)) throw new Error('Document is not a page')
    for (const att of Object.values(doc._attachments ?? {})) {
      if (att.data) att.data = await storable(att.data)
    }
    const res = await (pouchdb as unknown as PouchDB.Database<StoredPage>).put(doc)
    return res.rev
  }

  async deletePage(id: string): Promise<void> {
    const doc = await this.getPage(id)
    await pouchdb.remove(doc._id, doc._rev!)
  }

  async getPageAttachment(id: string, storedName: string): Promise<Blob | Buffer> {
    return await pouchdb.getAttachment(id, storedName)
  }

  /**
   * Compresses images; other files are stored as they are. An image keeps where
   * it is from in Immich, also if it is a copy of one that is stored already.
   */
  async prepareAttachment(
    file: File,
    immichId?: string,
  ): Promise<{ contentType: string; data: Blob }> {
    if (file.type.startsWith('image/')) {
      const data = await reducePicture(file)
      const id = immichId ?? (await readImmichId(file))
      return { contentType: 'image/jpeg', data: id ? await addImmichId(data, id) : data }
    }
    return { contentType: audioTypeOf(file.name, file.type) ?? file.type, data: file }
  }

  async addAttachment(id: string, file: File, immichId?: string): Promise<void> {
    const doc = await this.getEntry(id)
    const filename = uniqueAttachmentName(file.name, Object.keys(doc._attachments ?? {}))
    const { contentType, data } = await this.prepareAttachment(file, immichId)
    await this.putAttachment(id, filename, contentType, data)
  }

  /** Stores an attachment under exactly this name. */
  async putAttachment(id: string, name: string, contentType: string, data: Blob): Promise<void> {
    const doc = await this.getEntry(id)
    if (!doc._attachments) doc._attachments = {}
    doc._attachments[name] = { content_type: contentType, data: await storable(data) }
    doc.modifiedAt = Date.now()
    await pouchdb.put(doc, { force: true })
  }

  async getAttachment(id: string, filename: string): Promise<Blob | Buffer> {
    await this.getEntry(id)
    return await pouchdb.getAttachment(id, filename)
  }

  async deleteAttachment(id: string, filename: string): Promise<void> {
    const doc = await this.getEntry(id)
    delete doc._attachments?.[filename]
    doc.modifiedAt = Date.now()
    await pouchdb.put(doc)
  }

  async reset() {
    this.stopSync()
    syncListeners = []
    uploadTracker.reset()
    // Destroying the database while its indexes are being created can hang
    await indexesReady
    await pouchdb.destroy()
    pouchdb = new PouchDB<Entry>(this.name, isTest ? { adapter: 'memory' } : {})
    // Reinitialize indexes after reset
    indexesReady = initializeIndexes()
    await indexesReady
  }

  async getRemoteUrl(): Promise<string | undefined> {
    const cfg = await getConfigDoc()
    return cfg.remoteUrl
  }

  async saveRemoteUrl(url: string): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.remoteUrl = url
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getSyncEnabled(): Promise<boolean> {
    const cfg = await getConfigDoc()
    return cfg.syncEnabled ?? false
  }

  async saveSyncEnabled(enabled: boolean): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.syncEnabled = enabled
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async testRemote(url: string, username: string, password: string): Promise<void> {
    const testDb = createRemoteDatabase(url, username, password)
    // PouchDB's TypeScript typings don't expose the fetch helper
    const res = await (testDb as unknown as { fetch: (path: string) => Promise<Response> }).fetch(
      '_all_docs?limit=1',
    )
    if (!res.ok) {
      let err: { reason?: string; message?: string } = {}
      try {
        err = await res.json()
      } catch {
        err.message = res.statusText
      }
      throw err
    }
  }

  /**
   * Whether the server has a diary that isn't the one on this device: both have
   * entries, but not a single one in common. Changes nothing. Throws like sync
   * if the login is refused or both are encrypted with keys of their own.
   */
  async holdsOtherDiary(url: string, username: string, password: string): Promise<boolean> {
    const server = createRemoteDatabase(url, username, password)
    throwIfRefused(await server.info())
    const { ours, theirs } = await compareEncryption(server)
    if (isEncryptionSettings(ours) && theirs) return false // the same key
    if (!(await this.hasWrittenEntries())) return false
    const here = new Set(await this.listEntryIds())
    const { rows } = await server.allDocs({
      startkey: ENTRY_NAMESPACE,
      endkey: ENTRY_NAMESPACE + '\uffff',
    })
    return rows.length > 0 && !rows.some((row) => here.has(row.id))
  }

  /**
   * Before sync is turned on: takes over the encryption settings if the diary
   * on the server is encrypted. Throws if it is, but they are missing there.
   */
  async fetchRemoteEncryption(url: string, username: string, password: string): Promise<void> {
    const server = createRemoteDatabase(url, username, password)
    throwIfRefused(await server.info())
    if (await fetchEncryptionSettings(server)) return
    const { rows } = await server.allDocs({
      startkey: ENTRY_NAMESPACE + '\uffff',
      endkey: ENTRY_NAMESPACE,
      descending: true,
      limit: 50,
      include_docs: true,
    })
    if (rows.some((row) => row.doc?.isEncrypted)) throw { status: 409, reason: MISSING_ENCRYPTION }
  }

  async getRemoteAuth(key: CryptoKey): Promise<{ username: string; password: string } | null> {
    const cfg = await getConfigDoc()
    if (!cfg.remoteAuth) return null
    try {
      const decrypted = await decrypt(key, cfg.remoteAuth)
      return JSON.parse(decrypted) as { username: string; password: string }
    } catch {
      return null
    }
  }

  async saveRemoteAuth(username: string, password: string, key: CryptoKey): Promise<void> {
    const payload = await this.sealRemoteAuth(username, password, key)
    const cfg = await getConfigDoc()
    cfg.remoteAuth = payload
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async clearRemoteAuth(): Promise<void> {
    const cfg = await getConfigDoc()
    delete cfg.remoteAuth
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getImmichAuth(key: CryptoKey): Promise<ImmichAuth | null> {
    const cfg = await getConfigDoc()
    if (!cfg.immichAuth) return null
    try {
      return JSON.parse(await decrypt(key, cfg.immichAuth)) as ImmichAuth
    } catch {
      return null
    }
  }

  async saveImmichAuth(auth: ImmichAuth, key: CryptoKey): Promise<void> {
    const payload = await this.sealImmichAuth(auth, key)
    const cfg = await getConfigDoc()
    cfg.immichAuth = payload
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async clearImmichAuth(): Promise<void> {
    const cfg = await getConfigDoc()
    if (!cfg.immichAuth) return
    delete cfg.immichAuth
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getSavedPlaces(): Promise<SavedPlace[]> {
    const cfg = await getConfigDoc()
    return Array.isArray(cfg.savedPlaces) ? cfg.savedPlaces : []
  }

  async saveSavedPlaces(places: SavedPlace[]): Promise<void> {
    const cfg = await getConfigDoc()
    // Strip reactive proxies; PouchDB clones docs with structuredClone.
    cfg.savedPlaces = JSON.parse(JSON.stringify(places)) as SavedPlace[]
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getLockTimeout(): Promise<number> {
    const cfg = await getConfigDoc()
    return cfg.lockTimeout ?? 10
  }

  async saveLockTimeout(timeout: number): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.lockTimeout = timeout
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getDailyPromptDismissedOn(): Promise<string> {
    const cfg = await getConfigDoc()
    return cfg.dailyPromptDismissedOn ?? ''
  }

  async saveDailyPromptDismissedOn(day: string): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.dailyPromptDismissedOn = day
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  /** Whether this device loads maps and looks up place names at OpenStreetMap */
  async getMapSettings(): Promise<{ maps: boolean; placeNames: boolean }> {
    const cfg = await getConfigDoc()
    return { maps: cfg.maps ?? true, placeNames: cfg.placeNames ?? true }
  }

  async saveMapSettings(change: { maps?: boolean; placeNames?: boolean }): Promise<void> {
    const cfg = await getConfigDoc()
    Object.assign(cfg, change)
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getImmichFirst(): Promise<boolean> {
    const cfg = await getConfigDoc()
    return cfg.immichFirst ?? true
  }

  async saveImmichFirst(first: boolean): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.immichFirst = first
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getImmichSuggest(): Promise<boolean> {
    const cfg = await getConfigDoc()
    return cfg.immichSuggest ?? true
  }

  async saveImmichSuggest(suggest: boolean): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.immichSuggest = suggest
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getTypewriterMode(): Promise<boolean> {
    const cfg = await getConfigDoc()
    return cfg.typewriterMode ?? false
  }

  async saveTypewriterMode(enabled: boolean): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.typewriterMode = enabled
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  startSync(
    url: string,
    username: string,
    password: string,
    statusCb: (status: string, error?: string) => void,
  ) {
    setupSync(url, username, password, statusCb)
  }

  stopSync() {
    stopSync()
  }

  /**
   * How many entries and collections were changed here and are not on this sync
   * server yet, without asking it. Null if this device never synced with it.
   */
  async countUnsynced(url: string): Promise<number | null> {
    return uploadTracker.count(pouchdb, url)
  }

  /**
   * Returns the local PIN record. If only the old synced "pin" document
   * exists, its hash is moved into the local-only config first and the synced
   * document is deleted, so the PIN keeps working without depending on sync.
   */
  /** Whether this device has a PIN. Only reads, unlike `getPinRecord`. */
  async hasPin(): Promise<boolean> {
    return !!(await getConfigDoc()).pinRecord || !!(await getLegacyPinDoc())?.pinHash
  }

  async getPinRecord(): Promise<PinRecord | null> {
    const cfg = await getConfigDoc()
    if (cfg.pinRecord) {
      await this.removeLegacyPinDoc()
      return cfg.pinRecord
    }
    const legacy = await getLegacyPinDoc()
    if (!legacy?.pinHash) return null
    cfg.pinRecord = { v: 1, legacyHash: legacy.pinHash }
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
    await this.removeLegacyPinDoc()
    return cfg.pinRecord
  }

  /**
   * Saves the PIN record together with the secrets wrapped by the PIN key in
   * one write, so they can never get out of step.
   */
  async savePinRecord(
    record: PinRecord,
    wrapped: WrappedSecrets = {},
  ): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.pinRecord = record
    for (const field of ['remoteAuth', 'immichAuth', 'localWrappedMasterKey'] as const) {
      const value = wrapped[field]
      if (value === null) delete cfg[field]
      else if (value !== undefined) cfg[field] = value
    }
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async clearPinRecord(): Promise<void> {
    const cfg = await getConfigDoc()
    if (cfg.pinRecord) {
      delete cfg.pinRecord
      const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
      await cfgDb.put(cfg)
    }
    await this.removeLegacyPinDoc()
  }

  async removeLegacyPinDoc(): Promise<void> {
    const doc = await getLegacyPinDoc()
    if (!doc) return
    try {
      await pouchdb.remove(doc._id, doc._rev!)
    } catch (e) {
      // A concurrent sync may have deleted or changed it; try again next time
      console.warn('Could not remove legacy pin doc', e)
    }
  }

  /** Encrypts sync credentials for storage with savePinRecord. */
  async sealRemoteAuth(username: string, password: string, key: CryptoKey): Promise<string> {
    return encrypt(key, JSON.stringify({ username, password }))
  }

  /** Encrypts the Immich address and API key for storage with savePinRecord. */
  async sealImmichAuth(auth: ImmichAuth, key: CryptoKey): Promise<string> {
    return encrypt(key, JSON.stringify(auth))
  }

  /** Returns the payload with unsaved edits kept on this device, if any. */
  async getDrafts(): Promise<string | null> {
    try {
      const doc = await pouchdb.get<{ payload: string }>(DRAFTS_ID)
      return doc.payload
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async saveDrafts(payload: string): Promise<void> {
    const draftsDb = pouchdb as unknown as PouchDB.Database<{ payload: string }>
    let rev: string | undefined
    try {
      rev = (await draftsDb.get(DRAFTS_ID))._rev
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
    await draftsDb.put({ _id: DRAFTS_ID, _rev: rev, payload })
  }

  async clearDrafts(): Promise<void> {
    try {
      const doc = await pouchdb.get(DRAFTS_ID)
      await pouchdb.remove(doc)
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
  }

  async getLocalEncryptedMasterKey(): Promise<string | undefined> {
    const cfg = await getConfigDoc()
    return cfg.localWrappedMasterKey
  }

  async saveLocalEncryptedMasterKey(key: string): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.localWrappedMasterKey = key
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async clearLocalEncryptedMasterKey(): Promise<void> {
    const cfg = await getConfigDoc()
    delete cfg.localWrappedMasterKey
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  /**
   * The synced encryption settings, or null if encryption is off. A settings
   * doc from the pre-v2 format is ignored: that format was never released
   * for use, and its key wrapping is not trusted.
   */
  async getGlobalEncryptionSettings(): Promise<EncryptionSettings | null> {
    try {
      const doc = await pouchdb.get<EncryptionSettingsDoc>(ENCRYPTION_SETTINGS_ID)
      if (!isEncryptionSettings(doc)) return null
      return { v: doc.v, keyId: doc.keyId, slots: doc.slots }
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async saveGlobalEncryptionSettings(settings: EncryptionSettings): Promise<void> {
    const settingsDb = pouchdb as unknown as PouchDB.Database<EncryptionSettingsDoc>
    let rev: string | undefined
    try {
      rev = (await settingsDb.get(ENCRYPTION_SETTINGS_ID))._rev
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
    await settingsDb.put({ _id: ENCRYPTION_SETTINGS_ID, _rev: rev, ...settings })
  }

  /** The encryption settings this device last knew, whatever has synced since. */
  async getKnownEncryption(): Promise<EncryptionSettings | null> {
    try {
      const doc = await pouchdb.get<EncryptionSettingsDoc>(KNOWN_ENCRYPTION_ID)
      return { v: doc.v, keyId: doc.keyId, slots: doc.slots }
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async saveKnownEncryption(settings: EncryptionSettings): Promise<void> {
    const localDb = pouchdb as unknown as PouchDB.Database<EncryptionSettingsDoc>
    let rev: string | undefined
    try {
      rev = (await localDb.get(KNOWN_ENCRYPTION_ID))._rev
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
    await localDb.put({ _id: KNOWN_ENCRYPTION_ID, _rev: rev, ...settings })
  }

  async clearKnownEncryption(): Promise<void> {
    try {
      await pouchdb.remove(await pouchdb.get(KNOWN_ENCRYPTION_ID))
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
  }

  async getBackupConfig(): Promise<BackupConfig | null> {
    try {
      const doc = await (pouchdb as unknown as PouchDB.Database<BackupConfig>).get(BACKUP_CONFIG_ID)
      const { device, folder, every = 'week', seq, lastAt, unfinished } = doc
      const config: BackupConfig = { device, folder, every, seq, lastAt, unfinished }
      // From when backups had a password of their own
      if ('salt' in doc) await this.saveBackupConfig(config)
      return config
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async saveBackupConfig(config: BackupConfig): Promise<void> {
    const localDb = pouchdb as unknown as PouchDB.Database<BackupConfig>
    let rev: string | undefined
    try {
      rev = (await localDb.get(BACKUP_CONFIG_ID))._rev
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
    await localDb.put({ ...config, _id: BACKUP_CONFIG_ID, _rev: rev })
  }

  /** The number of the newest change, also of changes that came by sync. */
  async latestSeq(): Promise<number | string> {
    return (await pouchdb.info()).update_seq
  }

  /** Whether an entry or page was added, changed or deleted after change `seq`. */
  async hasContentChangedSince(seq: number | string): Promise<boolean> {
    const { results } = await pouchdb.changes({ since: seq })
    return results.some((r) => r.id.startsWith(ENTRY_NAMESPACE) || r.id.startsWith(PAGE_NAMESPACE))
  }

  async clearGlobalEncryptionSettings(): Promise<void> {
    try {
      const settingsDb = pouchdb as unknown as PouchDB.Database<EncryptionSettingsDoc>
      const doc = await settingsDb.get(ENCRYPTION_SETTINGS_ID)
      await settingsDb.remove(doc)
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
  }

  /** When the diary was last backed up, on any device; null if never. */
  async getLastBackupAt(): Promise<number | null> {
    try {
      const doc = await (pouchdb as unknown as PouchDB.Database<LastBackupDoc>).get(LAST_BACKUP_ID)
      return typeof doc.at === 'number' ? doc.at : null
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async saveLastBackupAt(at: number): Promise<void> {
    const backupDb = pouchdb as unknown as PouchDB.Database<LastBackupDoc>
    let rev: string | undefined
    try {
      rev = (await backupDb.get(LAST_BACKUP_ID))._rev
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
    await backupDb.put({ _id: LAST_BACKUP_ID, _rev: rev, at })
  }

  /** The diary's home time zone, on all devices; null if there is none yet. */
  async getHomeTimeZone(): Promise<string | null> {
    try {
      const doc = await (pouchdb as unknown as PouchDB.Database<{ timeZone: string }>).get(
        HOME_TIME_ZONE_ID,
      )
      return doc.timeZone || null
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async saveHomeTimeZone(timeZone: string): Promise<void> {
    const zoneDb = pouchdb as unknown as PouchDB.Database<{ timeZone: string }>
    let rev: string | undefined
    try {
      rev = (await zoneDb.get(HOME_TIME_ZONE_ID))._rev
    } catch (e: unknown) {
      if ((e as { status?: number }).status !== 404) throw e
    }
    await zoneDb.put({ _id: HOME_TIME_ZONE_ID, _rev: rev, timeZone })
  }

  /** The devices that sync this diary; each one writes its own document. */
  async listDevices(): Promise<StoredDevice[]> {
    const devices = pouchdb as unknown as PouchDB.Database<StoredDevice>
    const result = await devices.allDocs({
      startkey: DEVICE_NAMESPACE,
      endkey: DEVICE_NAMESPACE + '\uffff',
      include_docs: true,
    })
    return result.rows.map((r) => r.doc!)
  }

  async getDevice(id: string): Promise<StoredDevice | null> {
    try {
      return await (pouchdb as unknown as PouchDB.Database<StoredDevice>).get(id)
    } catch (e: unknown) {
      if ((e as { status?: number }).status === 404) return null
      throw e
    }
  }

  async putDevice(doc: StoredDevice): Promise<void> {
    await (pouchdb as unknown as PouchDB.Database<StoredDevice>).put(doc)
  }

  async deleteDevice(id: string): Promise<void> {
    const doc = await this.getDevice(id)
    if (doc) await pouchdb.remove(doc._id, doc._rev!)
  }

  async getTimelineViewMode(): Promise<'list' | 'cards'> {
    const cfg = await getConfigDoc()
    return cfg.timelineViewMode ?? 'list'
  }

  async saveTimelineViewMode(mode: 'list' | 'cards'): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.timelineViewMode = mode
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getLastUnlockDate(): Promise<string | undefined> {
    const cfg = await getConfigDoc()
    return cfg.lastUnlockDate
  }

  async saveLastUnlockDate(date: string): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.lastUnlockDate = date
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getBiometricData(): Promise<{
    enrollment: BiometricEnrollment | null
    hasLegacyPlaintextPin: boolean
  }> {
    const cfg = await getConfigDoc()
    const { biometricCredentialId, biometricPrfSalt, biometricIv, biometricWrappedPin } = cfg
    return {
      enrollment:
        biometricCredentialId && biometricPrfSalt && biometricIv && biometricWrappedPin
          ? {
              credentialId: biometricCredentialId,
              prfSalt: biometricPrfSalt,
              iv: biometricIv,
              wrappedPin: biometricWrappedPin,
            }
          : null,
      hasLegacyPlaintextPin: cfg.biometricPin !== undefined,
    }
  }

  async saveBiometricData(enrollment: BiometricEnrollment): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.biometricCredentialId = enrollment.credentialId
    cfg.biometricPrfSalt = enrollment.prfSalt
    cfg.biometricIv = enrollment.iv
    cfg.biometricWrappedPin = enrollment.wrappedPin
    delete cfg.biometricPin
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async clearBiometricData(): Promise<void> {
    const cfg = await getConfigDoc()
    delete cfg.biometricCredentialId
    delete cfg.biometricPrfSalt
    delete cfg.biometricIv
    delete cfg.biometricWrappedPin
    delete cfg.biometricPin
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  /** How large the text of entries is, and how long its lines are, on this device */
  async getTextLayout(): Promise<{ textSize: TextSize; lineWidth: LineWidth }> {
    const { textSize = 'medium', lineWidth = 'medium' } = await getConfigDoc()
    return { textSize, lineWidth }
  }

  async saveTextLayout(layout: { textSize?: TextSize; lineWidth?: LineWidth }): Promise<void> {
    const cfg = Object.assign(await getConfigDoc(), layout)
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getFont(): Promise<string> {
    const cfg = await getConfigDoc()
    return cfg.font ?? 'serif'
  }

  async saveFont(font: string): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.font = font
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  /** The chosen language, or else the one in the address, as links of the product page have it, or of the browser. */
  async getLanguage(german = /^\/docs\/de(\/|$)/.test(location.pathname)): Promise<string> {
    const cfg = await getConfigDoc()
    const asked = new URLSearchParams(location.search).get('lang')
    if (!cfg.language && (asked === 'en' || asked === 'de')) return asked
    return cfg.language ?? (german || navigator.language.startsWith('de') ? 'de' : 'en')
  }

  async saveLanguage(language: string): Promise<void> {
    const cfg = await getConfigDoc()
    if (cfg.language === language) return
    cfg.language = language
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getTimeFormat(): Promise<TimeFormat> {
    const cfg = await getConfigDoc()
    return cfg.timeFormat ?? 'auto'
  }

  async saveTimeFormat(format: TimeFormat): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.timeFormat = format
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }

  async getLockAppearance(): Promise<{ style: LockStyleChoice; season: LockSeasonChoice }> {
    const cfg = await getConfigDoc()
    return { style: cfg.lockStyle ?? 'discs', season: cfg.lockSeason ?? 'auto' }
  }

  async saveLockAppearance(style: LockStyleChoice, season: LockSeasonChoice): Promise<void> {
    const cfg = await getConfigDoc()
    cfg.lockStyle = style
    cfg.lockSeason = season
    const cfgDb = pouchdb as unknown as PouchDB.Database<ConfigDoc>
    await cfgDb.put(cfg)
  }
}

// Create and export a singleton instance
const defaultName = import.meta.env?.VITEST
  ? `test-${Math.random().toString(36).slice(2)}`
  : 'gedankenbuch-entries'
const db = new GedankenbuchDatabase(defaultName)
export default db
