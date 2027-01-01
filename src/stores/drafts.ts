import { defineStore } from 'pinia'
import type { RouteLocationRaw } from 'vue-router'
import type { JSONContent } from '@tiptap/core'
import db from '@/services/db'
import { encrypt, decrypt } from '@/services/crypto'
import { entryDomId } from '@/utils/entryDomId'
import { pageRoute } from '@/utils/pageRoute'
import { PAGE_NAMESPACE, type PageBody } from '@/types/page'

/**
 * Unsaved edits of one entry or page. A field is only present when the user changed
 * it, so restoring a title edit doesn't overwrite content with a stale copy.
 */
export interface EntryDraft {
  entryId: string
  title?: string
  /** Sanitized HTML from the editor */
  content?: string
  contentJSON?: JSONContent
  /** The entry's saved text when the edit began, to notice changes made elsewhere since */
  base?: string
  /** Tags added while writing, which are saved with the text */
  tags?: string[]
  /** The other fields of the form, when the draft is of a page */
  page?: Partial<PageBody>
  /** Ids of the pages chosen to be inside the page */
  pagesIn?: string[]
  savedAt: number
}

export type DraftSource = () => Omit<EntryDraft, 'savedAt'> | null

// Drafts older than this are dropped on restore, e.g. for an entry that was
// deleted on another device and so never shows up to take its draft.
const MAX_DRAFT_AGE_MS = 30 * 24 * 60 * 60 * 1000

// Open editors, by entry id. Not reactive: only read when drafts are stored.
const sources = new Map<string, DraftSource>()
let pendingWrite: Promise<void> = Promise.resolve()

// Keep unsaved text when typing pauses this long...
const AUTOSAVE_DELAY_MS = 1000
// ...or at the latest this long after it changed, if it doesn't
const AUTOSAVE_MAX_WAIT_MS = 5000
let timer: ReturnType<typeof setTimeout> | undefined
let unsavedSince: number | undefined

/**
 * How drafts may be stored right now: encrypted with the PIN key, as plain
 * text if the diary itself is, not at all ('none'), or 'locked' while the
 * stored ones must be left alone.
 */
export type DraftProtection = CryptoKey | 'plain' | 'none' | 'locked'
let getProtection: () => DraftProtection = () => 'locked'

/** Set by the lock store, which imports this one. */
export function setDraftProtection(source: () => DraftProtection): void {
  getProtection = source
}

// False once it's known that this app stored no drafts, so there are none to remove
let mayBeStored = true

/** Replaces the stored drafts, after any write already on its way. */
function write(drafts: EntryDraft[], key: CryptoKey | null): Promise<void> {
  if (!drafts.length && !mayBeStored) return pendingWrite
  mayBeStored = drafts.length > 0
  pendingWrite = pendingWrite
    .then(async () => {
      if (!drafts.length) return db.clearDrafts()
      const json = JSON.stringify({ v: 1, drafts })
      await db.saveDrafts(key ? await encrypt(key, json) : json)
    })
    .catch((e) => {
      mayBeStored = true
      console.error('Failed to keep unsaved edits', e)
    })
  return pendingWrite
}

function isDraft(value: unknown): value is EntryDraft {
  if (!value || typeof value !== 'object') return false
  const d = value as Partial<EntryDraft>
  return (
    typeof d.entryId === 'string' &&
    typeof d.savedAt === 'number' &&
    (d.title === undefined || typeof d.title === 'string') &&
    (d.content === undefined || typeof d.content === 'string') &&
    (d.tags === undefined ||
      (Array.isArray(d.tags) && d.tags.every((tag) => typeof tag === 'string'))) &&
    (d.title !== undefined || d.content !== undefined || d.tags !== undefined)
  )
}

/**
 * Keeps unsaved edits across a lock, a reload or a crash. Shortly after typing
 * stops, and when the diary locks, the open editors are read and their changes
 * are written to a _local doc, which never syncs. It is encrypted with the PIN
 * key if there is a PIN. After unlock or start they are handed back to the
 * entries, which reopen their editors with the draft. Only an explicit save
 * changes the entry itself.
 */
export const useDraftsStore = defineStore('drafts', {
  state: () => ({
    /** Drafts restored at unlock or start that no entry has taken yet */
    restored: {} as Record<string, EntryDraft>,
    /** Entry to scroll to after unlock or start. Kept apart from `restored`, which entries empty as they mount. */
    landingEntryId: null as string | null,
  }),
  actions: {
    /** Where to go after unlock or start: the first entry or page with a draft, if any. Only answers once. */
    takeLandingRoute(): RouteLocationRaw {
      const id = this.landingEntryId
      this.landingEntryId = null
      if (id?.startsWith(PAGE_NAMESPACE)) return pageRoute(id)
      return id ? { path: '/', hash: '#' + entryDomId(id) } : '/'
    },
    /**
     * Lets an open editor offer its changes. Returns an unregister function, to
     * call once they are saved or discarded.
     */
    register(entryId: string, source: DraftSource): () => void {
      sources.set(entryId, source)
      return () => {
        if (sources.get(entryId) !== source) return
        sources.delete(entryId)
        void this.autosave()
      }
    },
    /** Current drafts: the open editors' changes plus restored drafts not taken yet. */
    collect(): EntryDraft[] {
      const now = Date.now()
      const drafts = new Map<string, EntryDraft>()
      for (const draft of Object.values(this.restored)) drafts.set(draft.entryId, draft)
      for (const [entryId, source] of sources) {
        try {
          const draft = source()
          if (draft) drafts.set(entryId, { ...draft, entryId, savedAt: now })
        } catch (e) {
          console.error('Failed to read unsaved edits', e)
        }
      }
      return [...drafts.values()]
    },
    /**
     * Saves the current drafts encrypted with `key` as the diary locks. Reads
     * the editors synchronously, so call it before the lock unmounts them.
     */
    stash(key: CryptoKey | null): Promise<void> {
      const drafts = this.collect()
      this.restored = {}
      this.landingEntryId = null
      if (key) return write(drafts, key)
      // No PIN key to protect them with; don't write plaintext to disk.
      if (drafts.length) console.warn('Unsaved edits could not be kept: no PIN key')
      return pendingWrite
    },
    /** Call after every change to unsaved text: keeps it once typing pauses. */
    touch(): void {
      const now = Date.now()
      unsavedSince ??= now
      clearTimeout(timer)
      const wait = Math.min(AUTOSAVE_DELAY_MS, unsavedSince + AUTOSAVE_MAX_WAIT_MS - now)
      timer = setTimeout(() => void this.autosave(), Math.max(0, wait))
    },
    /** Makes the stored drafts match the open editors, removing those that were saved or discarded. */
    autosave(): Promise<void> {
      clearTimeout(timer)
      unsavedSince = undefined
      const protection = getProtection()
      if (protection === 'locked') return pendingWrite
      if (protection === 'none') return write([], null)
      return write(this.collect(), protection === 'plain' ? null : protection)
    },
    /**
     * Loads the drafts kept when the app was locked or closed. `key` is null
     * for a diary without a PIN. They stay stored until saved or discarded.
     */
    async restore(key: CryptoKey | null): Promise<void> {
      await pendingWrite
      let payload: string | null
      try {
        payload = await db.getDrafts()
      } catch (e) {
        console.error('Failed to read unsaved edits', e)
        return
      }
      mayBeStored = !!payload
      if (!payload) return
      try {
        const isPlain = payload.startsWith('{') // encrypted ones are base64
        if (!isPlain && !key) throw new Error('No PIN key')
        const json = isPlain ? payload : await decrypt(key!, payload)
        const parsed = JSON.parse(json) as { drafts?: unknown }
        const cutoff = Date.now() - MAX_DRAFT_AGE_MS
        const restored: Record<string, EntryDraft> = { ...this.restored }
        for (const draft of Array.isArray(parsed.drafts) ? parsed.drafts : []) {
          if (isDraft(draft) && draft.savedAt >= cutoff) restored[draft.entryId] = draft
        }
        this.restored = restored
        this.landingEntryId = Object.keys(restored)[0] ?? null
      } catch (e) {
        // E.g. the PIN changed since; the key that sealed them is gone.
        console.error('Discarding unsaved edits that could not be decrypted', e)
        await write([], null)
      }
    },
    /** Keeps an editor's changes for the one that takes its place, e.g. on another day of the timeline. */
    handOver(draft: Omit<EntryDraft, 'savedAt'>): void {
      this.restored = { ...this.restored, [draft.entryId]: { ...draft, savedAt: Date.now() } }
    },
    /** Hands the restored draft for an entry to its editor, once. */
    take(entryId: string): EntryDraft | null {
      const draft = this.restored[entryId]
      if (!draft) return null
      const rest = { ...this.restored }
      delete rest[entryId]
      this.restored = rest
      return draft
    },
  },
})
