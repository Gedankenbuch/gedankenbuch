import { ENTRY_NAMESPACE } from '@/types'
import { PAGE_NAMESPACE } from '@/types/page'

/** How far this device has uploaded its changes. `_local` documents never sync. */
const UPLOADED_ID = '_local/sync-uploaded'

type Uploaded = { url: string; seq: number | string }
type LocalDb = PouchDB.Database<Uploaded>

const isContent = (id: string) => id.startsWith(ENTRY_NAMESPACE) || id.startsWith(PAGE_NAMESPACE)

// Null until it was read or sync got going
let uploaded: Uploaded | null = null
/** What came from the server, by id. It is new here, but needs no upload. */
const received = new Map<string, string>()
let saving = Promise.resolve()

async function load(db: LocalDb): Promise<Uploaded | null> {
  try {
    const { url, seq } = await db.get(UPLOADED_ID)
    return { url, seq }
  } catch (e: unknown) {
    if ((e as { status?: number }).status === 404) return null
    throw e
  }
}

function save(db: LocalDb): void {
  const state = uploaded!
  saving = saving
    .then(async () => {
      if (state !== uploaded) return // a newer one follows
      const rev = await db.get(UPLOADED_ID).then(
        (doc) => doc._rev,
        () => undefined,
      )
      await db.put({ _id: UPLOADED_ID, _rev: rev, ...state })
    })
    .catch((e) => console.warn('Failed to note what was uploaded', e)) // another tab was faster
}

/**
 * Keeps track of what still has to be uploaded, so that this can be told at
 * once and without asking the server. Call `prepare` before sync starts.
 */
export const uploadTracker = {
  async prepare(db: PouchDB.Database, url: string): Promise<{ upTo: number | string }> {
    const local = db as unknown as LocalDb
    const known = uploaded ?? (await load(local))
    uploaded = known?.url === url ? known : { url, seq: 0 }
    return { upTo: (await db.info()).update_seq }
  },

  /** Follows the uploading half of a sync that was just started. */
  follow(
    db: PouchDB.Database,
    sync: unknown,
    url: string,
    upTo: number | string,
    isCurrent: () => boolean,
  ): void {
    const local = db as unknown as LocalDb
    const note = (seq: number | string) => {
      if (!isCurrent()) return
      uploaded = { url, seq }
      save(local)
    }
    let started = false
    // Not in the types: PouchDB reports here how far it got, after each batch
    const push = (sync as { push: NodeJS.EventEmitter }).push
    push.on('checkpoint', (info: { checkpoint?: number | string }) => {
      if (info.checkpoint === undefined) return
      started = true
      note(info.checkpoint)
    })
    // With nothing to upload there is no checkpoint, only this
    push.on('paused', (err?: unknown) => {
      if (err || started) return
      started = true
      note(upTo)
    })
  },

  receive(docs: { _id?: string; _rev?: string }[]): void {
    for (const { _id, _rev } of docs) {
      if (_id && _rev && isContent(_id)) received.set(_id, _rev)
    }
  },

  /**
   * How many entries and collections were added, changed or deleted here and
   * are not on the server yet. Null if this device never synced with it.
   */
  async count(db: PouchDB.Database, url: string): Promise<number | null> {
    const state = uploaded ?? (await load(db as unknown as LocalDb))
    if (state?.url !== url) return null
    const { results } = await db.changes({ since: state.seq })
    return results.filter((r) => isContent(r.id) && received.get(r.id) !== r.changes[0]?.rev).length
  },

  reset(): void {
    uploaded = null
    received.clear()
  },
}
