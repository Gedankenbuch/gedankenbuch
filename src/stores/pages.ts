import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { generate } from 'xksuid'
import db from '@/services/db'
import { openPage, readPageAttachment, sealPage, sealPageAttachment } from '@/services/pageCrypto'
import type { Entry } from '@/types'
import { PAGE_NAMESPACE, type Page, type PageBody, type StoredPage } from '@/types/page'
import { isBirthday } from '@/utils/birthday'
import { childrenByParent, reachable } from '@/utils/collectionTree'
import { canMergePages, mergedBody } from '@/utils/mergePages'
import { groupNames } from '@/utils/pageGroups'
import { entryTime, oldestFirst } from '@/utils/entryTime'
import { decryptEntry, requireKeyring, storedTagFilter, useEntriesStore } from './entries'
import { toBlob } from '@/utils/toBlob'
import { useLockStore } from './lock'

/** An entry's id and time (as `entryTime`), as far as a page needs it to count and sort. */
export interface EntryRef {
  id: string
  timestamp: number
  restricted?: boolean
}

/** An empty list isn't stored. */
const listOrNone = (ids: string[]) => (ids.length ? ids : undefined)

const isConflict = (e: unknown) => (e as { status?: number } | null)?.status === 409

/**
 * Pages: people, journeys and other things that several entries are about.
 * A page is linked to its entries by a tag, so an entry can belong to many.
 *
 * All pages are decrypted into memory when they are first needed, and
 * dropped when the diary locks or its keys change.
 */
export const usePagesStore = defineStore('pages', () => {
  const lockStore = useLockStore()

  const pages = ref<Page[]>([])
  const loaded = ref(false)
  /** Pages that can't be decrypted on this device */
  const unreadableCount = ref(0)

  // Something on screen uses the pages, so load them again after an unlock
  let wanted = false
  // Raised when the pages are dropped, so a running load doesn't bring them back
  let generation = 0
  let running: Promise<void> | null = null

  function clear(): void {
    generation++
    running = null
    pages.value = []
    unreadableCount.value = 0
    loaded.value = false
  }

  /** Reads all pages again. */
  function load(): Promise<void> {
    wanted = true
    if (lockStore.locked) return Promise.resolve()
    const gen = ++generation
    const run = (async () => {
      const docs = await db.listPages()
      const opened: Page[] = []
      let unreadable = 0
      for (const doc of docs) {
        try {
          opened.push(await openPage(lockStore.keyring, doc))
        } catch (e) {
          unreadable++
          if (lockStore.keyring) console.error('Failed to read page', doc._id, e)
        }
      }
      if (gen !== generation) return
      pages.value = opened
      unreadableCount.value = unreadable
      loaded.value = true
    })().finally(() => {
      if (gen === generation) running = null
    })
    running = run
    return run
  }

  /** Reads the pages unless they are loaded already. */
  function ensureLoaded(): Promise<void> {
    if (loaded.value) return Promise.resolve()
    return running ?? load()
  }

  /** Starts reading the pages for something that can do without them until then. */
  function preload(): void {
    ensureLoaded().catch((e) => console.error('Failed to load pages', e))
  }

  /** Reads the pages again if anything has needed them so far. */
  /** Goes up when entries arrive from another device, so open pages can refresh. */
  const syncedEntries = ref(0)

  function reloadIfUsed(): Promise<void> {
    return wanted ? load() : Promise.resolve()
  }

  // At once (sync), so nothing readable outlives the keys
  watch(
    () => [lockStore.locked, lockStore.keyring],
    () => {
      clear()
      if (wanted && !lockStore.locked) preload()
    },
    { flush: 'sync' },
  )

  const byId = computed(() => new Map(pages.value.map((p) => [p._id, p])))
  const byTag = computed(() => {
    const map = new Map<string, Page>()
    for (const p of pages.value) if (p.tag && !map.has(p.tag)) map.set(p.tag, p)
    return map
  })
  /**
   * The page of the person who keeps the diary. Should two devices have set
   * one each, both choose the same.
   */
  const me = computed(() =>
    pages.value
      .filter((p) => p.kind === 'person' && p.self)
      .reduce<Page | undefined>((a, b) => (a && a._id < b._id ? a : b), undefined),
  )
  const tags = computed(() => [...byTag.value.keys()])

  const children = computed(() => childrenByParent(pages.value))
  /** While the diary is locked, hidden pages don't show in others. */
  const isShown = (page: Page) => !page.restricted || lockStore.entriesUnlocked
  /** Whether a tag belongs to a hidden page, so it doesn't show while that is locked. */
  function isTagHidden(tag: string): boolean {
    const page = byTag.value.get(tag)
    return !!page && !isShown(page)
  }
  // The filter would go on showing whose entries these are, also after a reload
  watch(
    [() => lockStore.entriesUnlocked, byTag],
    ([unlocked]) => {
      const entriesStore = useEntriesStore()
      const shown = entriesStore.filterTags.filter((tag) => !isTagHidden(tag))
      if (!unlocked && shown.length < entriesStore.filterTags.length) {
        entriesStore.setTagFilter(shown)
      }
    },
  )
  /** The pages directly inside a page. */
  const pagesIn = (id: string): Page[] => (children.value.get(id) ?? []).filter(isShown)
  /** The pages that a page directly belongs to. */
  const parentsOf = (page: Page): Page[] =>
    (page.partOf ?? [])
      .map((id) => byId.value.get(id))
      .filter((p): p is Page => !!p && p._id !== page._id && isShown(p))

  /** The pages given and all inside them, by id, also hidden ones. */
  const idsWithin = (ids: string[]) =>
    reachable(ids, (id) => (children.value.get(id) ?? []).map((p) => p._id))
  /** The pages given and all they are inside of, by id, also hidden ones. */
  const idsAround = (ids: string[]) => reachable(ids, (id) => byId.value.get(id)?.partOf ?? [])

  /** The groups that pages of a kind have, apart from those only hidden pages or `exceptId` have. */
  const groupsOf = (kind: string, locale: string, exceptId?: string): string[] =>
    groupNames(
      pages.value.filter((p) => p._id !== exceptId && isShown(p)),
      kind,
      locale,
    )

  /** The tags of a page and of all pages inside it: entries with any of them are on it. */
  function tagsWithin(page: Page): string[] {
    const ids = reachable([page._id], (id) => pagesIn(id).map((p) => p._id))
    const found = [...ids].map((id) => (id === page._id ? page : byId.value.get(id))?.tag)
    return [...new Set(found.filter((tag) => !!tag) as string[])]
  }

  /** The entries on a page, oldest first. `tagged` holds those of the tags within it. */
  function entriesOn(page: Page, tagged: Map<string, EntryRef[]>): EntryRef[] {
    const lists = tagsWithin(page).flatMap((tag) => tagged.get(tag) ?? [])
    const unique = new Map(lists.map((ref) => [ref.id, ref]))
    return [...unique.values()].sort((a, b) => a.timestamp - b.timestamp)
  }

  /** People with a birthday on the day, apart from hidden pages. */
  function birthdaysOn(date: Date): Page[] {
    return pages.value.filter(
      (p) =>
        p.kind === 'person' &&
        isBirthday(p.born, date) &&
        (!p.restricted || lockStore.entriesUnlocked),
    )
  }

  function show(page: Page): Page {
    wanted = true
    // A load that started before this write would show the old version
    if (running) void load()
    const i = pages.value.findIndex((p) => p._id === page._id)
    if (i === -1) pages.value.push(page)
    else pages.value[i] = page
    return page
  }

  /**
   * Changes a page. `change` gets the stored page, opened, and returns the
   * new one with its attachments in stored form. Runs again if another
   * device's version arrived in between, so neither change is lost.
   */
  async function write(
    id: string,
    change: (
      page: Page,
      doc: StoredPage,
    ) => Promise<{
      body: Partial<PageBody>
      attachments?: StoredPage['_attachments']
    }>,
  ): Promise<Page> {
    for (let attempt = 0; ; attempt++) {
      const keyring = requireKeyring()
      const doc = await db.getPage(id)
      // Throws rather than saving over a page that can't be read
      const page = await openPage(keyring, doc)
      const { body, attachments = doc._attachments } = await change(page, doc)
      const stored = await sealPage(keyring, { ...page, ...body })
      if (attachments && Object.keys(attachments).length) stored._attachments = attachments
      try {
        await db.putPage(stored)
      } catch (e) {
        if (isConflict(e) && attempt < 3) continue
        throw e
      }
      return show(await openPage(keyring, await db.getPage(id)))
    }
  }

  async function create(body: PageBody): Promise<Page> {
    const keyring = requireKeyring()
    const page: Page = { ...body, _id: PAGE_NAMESPACE + generate() }
    page._rev = await db.putPage(await sealPage(keyring, page))
    if (body.self) await clearSelfExcept(page._id)
    return show(page)
  }

  /** Only one page is the diary keeper's own. */
  async function clearSelfExcept(id: string): Promise<void> {
    for (const other of pages.value.filter((p) => p.self && p._id !== id)) {
      await write(other._id, async () => ({ body: { self: undefined } }))
    }
  }

  /** Saves the given fields and leaves the others as they are. */
  async function update(id: string, changes: Partial<PageBody>): Promise<Page> {
    const page = await write(id, async () => ({ body: changes }))
    if ('self' in changes) await clearSelfExcept(id)
    return page
  }

  /** Puts pages into another page and takes others out of it. */
  async function setPagesIn(id: string, wanted: string[]): Promise<void> {
    const before = (children.value.get(id) ?? []).map((p) => p._id)
    for (const child of new Set([...before, ...wanted])) {
      const isIn = wanted.includes(child)
      if (isIn === before.includes(child)) continue
      await write(child, async ({ partOf = [] }) => {
        const others = partOf.filter((other) => other !== id)
        return { body: { partOf: listOrNone(isIn ? [...others, id] : others) } }
      })
    }
  }

  /**
   * Renames a tag on its entries and on the page it belongs to. If another
   * page has the new name, the two pages become one, see mergedBody. The page
   * comes last: if this stops halfway, it still has the old tag and running it
   * again does the rest. Returns the page that has the tag now, if any.
   */
  async function renameTag(
    from: string,
    to: string,
    {
      pageId = byTag.value.get(from)?._id,
      onProgress,
    }: { pageId?: string; onProgress?: (done: number, total: number) => void } = {},
  ): Promise<string | undefined> {
    if (from === to) return pageId
    const page = pageId ? byId.value.get(pageId) : undefined
    const owner = pages.value.find((p) => p.tag === to && p._id !== pageId)
    if (page && owner && !canMergePages(page, owner)) {
      throw new Error('Pages of different kinds cannot be merged')
    }
    const entriesStore = useEntriesStore()
    const refs = (await entriesByTag([from])).get(from) ?? []
    await entriesStore.renameTagOnEntries(
      refs.map((r) => r.id),
      from,
      to,
      onProgress,
    )
    if (page && owner) await mergeInto(owner._id, page._id)
    else if (page) await update(page._id, { tag: to })
    if (entriesStore.filterTags.includes(from)) {
      entriesStore.setTagFilter([
        ...new Set(entriesStore.filterTags.map((t) => (t === from ? to : t))),
      ])
    }
    return owner?._id ?? page?._id
  }

  /** Removes a tag from all entries that have it, and from the timeline's filter. */
  async function removeTag(
    tag: string,
    onProgress?: (done: number, total: number) => void,
  ): Promise<void> {
    const entriesStore = useEntriesStore()
    const refs = (await entriesByTag([tag])).get(tag) ?? []
    await entriesStore.setTagOnEntries(
      refs.map((r) => r.id),
      tag,
      false,
      onProgress,
    )
    if (entriesStore.filterTags.includes(tag)) {
      entriesStore.setTagFilter(entriesStore.filterTags.filter((t) => t !== tag))
    }
  }

  /** Moves what a page says to another one, and deletes it once that is saved. */
  async function mergeInto(id: string, fromId: string): Promise<void> {
    const from = await openPage(requireKeyring(), await db.getPage(fromId))
    const picture = await getCover(from)
    const merged = await write(id, async (page) => ({ body: mergedBody(page, from) }))
    if (picture && !merged.cover) {
      await setCover(id, new File([picture], 'cover', { type: picture.type }))
    }
    // What was inside the other one is inside this one now
    for (const child of children.value.get(fromId) ?? []) {
      await write(child._id, async ({ partOf = [] }) => {
        const moved = new Set(partOf.map((other) => (other === fromId ? id : other)))
        moved.delete(child._id)
        return { body: { partOf: listOrNone([...moved]) } }
      })
    }
    await remove(fromId)
  }

  /** Deletes the page. Its entries keep their tag. */
  async function remove(id: string): Promise<void> {
    await db.deletePage(id)
    if (running) void load()
    pages.value = pages.value.filter((p) => p._id !== id)
  }

  /** Replaces the page's picture, or removes it when `file` is null. */
  async function setCover(id: string, file: File | null, immichId?: string): Promise<Page> {
    const picture = file && (await db.prepareAttachment(file, immichId))
    return write(id, async (page, doc) => {
      const attachments = { ...doc._attachments }
      if (page.cover) {
        delete attachments[page._attachments?.[page.cover]?.storedName ?? page.cover]
      }
      if (!picture) return { body: { cover: undefined }, attachments }
      const name = `cover-${Date.now()}`
      const [stored, att] = await sealPageAttachment(
        requireKeyring(),
        id,
        name,
        picture.contentType,
        picture.data,
      )
      attachments[stored] = att
      return { body: { cover: name }, attachments }
    })
  }

  /** The page's picture, or null if it has none. */
  async function getCover(page: Page): Promise<Blob | null> {
    if (!page.cover) return null
    return readPageAttachment(lockStore.keyring, page, page.cover, async (id, name) =>
      toBlob(await db.getPageAttachment(id, name)),
    )
  }

  /** The entries of each tag, oldest first. Tags without entries are left out. */
  async function entriesByTag(names: string[]): Promise<Map<string, EntryRef[]>> {
    const tokens = await storedTagFilter(names)
    const nameOf = new Map<string, string>()
    names.forEach((name, i) => {
      nameOf.set(tokens[i], name)
      // Entries not encrypted yet still have the plain name
      nameOf.set(name, name)
    })
    const found = new Map<string, EntryRef[]>()
    for (const { tags: stored, id, restricted, ...moment } of await db.listTaggedEntries()) {
      const ref = { id, timestamp: entryTime(moment), restricted }
      for (const tag of new Set(stored)) {
        const name = nameOf.get(tag)
        if (name === undefined) continue
        const list = found.get(name)
        if (list) list.push(ref)
        else found.set(name, [ref])
      }
    }
    for (const list of found.values()) list.sort((a, b) => a.timestamp - b.timestamp)
    return found
  }

  /** Readable entries with any of the tags, oldest first. */
  async function entriesWithTag(...names: string[]): Promise<Entry[]> {
    if (!names.length) return []
    const refs = [...(await entriesByTag(names)).values()].flat()
    const docs = await db.getEntriesByIds([...new Set(refs.map((r) => r.id))])
    const entries = await Promise.all(docs.map(decryptEntry))
    return entries.sort(oldestFirst)
  }

  return {
    pages,
    loaded,
    unreadableCount,
    byId,
    me,
    byTag,
    tags,
    isTagHidden,
    pagesIn,
    parentsOf,
    idsWithin,
    idsAround,
    groupsOf,
    tagsWithin,
    entriesOn,
    setPagesIn,
    birthdaysOn,
    load,
    ensureLoaded,
    preload,
    syncedEntries,
    reloadIfUsed,
    create,
    update,
    renameTag,
    removeTag,
    remove,
    setCover,
    getCover,
    entriesByTag,
    entriesWithTag,
  }
})

// Pages created, changed or deleted on another device
db.onSyncChange((change) => {
  if ((change.direction as string) !== 'pull') return
  const docs = change.change?.docs || []
  if (docs.some((d) => d._id.startsWith('entries/'))) usePagesStore().syncedEntries++
  if (docs.some((d) => d._id.startsWith(PAGE_NAMESPACE))) {
    usePagesStore()
      .reloadIfUsed()
      .catch((e) => console.error('Failed to reload pages', e))
  }
})
