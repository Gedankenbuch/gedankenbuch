/**
 * Pages against the real (in-memory) PouchDB: how they are stored with and
 * without end-to-end encryption, and that locking, backups and switching
 * encryption on and off treat them like entries.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import db from '@/services/db'
import { BlobSink } from '@/services/backup'
import type { Entry } from '@/types'
import type { StoredPage } from '@/types/page'
import { settle } from './settle'
import { useDraftsStore } from '../drafts'
import { EncryptionLockedError, useEntriesStore } from '../entries'
import { useLockStore } from '../lock'
import { usePagesStore } from '../pages'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const PASSPHRASE = 'correct horse battery staple'
const SECRET_WORDS = ['Oma Helga', 'Pralinen', 'oma-tag', 'person', '1941', 'cover-', 'image/']

const bytes = async (b: Blob | null) => Array.from(new Uint8Array(await b!.arrayBuffer()))
// Not an image type, so the picture isn't resized, which needs a real canvas
const picture = (...data: number[]) =>
  new File([new Uint8Array(data)], 'x', { type: 'application/x-test' })

describe('pages', () => {
  let lock: ReturnType<typeof useLockStore>
  let entries: ReturnType<typeof useEntriesStore>
  let pages: ReturnType<typeof usePagesStore>

  async function start() {
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    pages = usePagesStore()
    await lock.load()
  }

  beforeEach(async () => {
    await db.reset()
    await start()
    await lock.setPin('1234')
    await lock.unlock('1234')
  }, 90000)

  afterEach(async () => {
    await settle(entries)
  })

  const createHelga = () =>
    pages.create({
      kind: 'person',
      title: 'Oma Helga',
      content: '<p>Pralinen</p>',
      tag: 'oma-tag',
      born: '1941-03-02',
    })

  it('saves only the given fields and keeps ones it does not know', async () => {
    const { _id } = await createHelga()
    const stored = await db.getPage(_id)
    // As if a newer version on another device had written it
    await db.putPage({
      ...stored,
      body: { ...stored.body!, kind: 'milestone', future: 7 } as StoredPage['body'],
    })
    await pages.update(_id, { title: 'Helga', born: undefined })

    const { body } = await db.getPage(_id)
    expect(body).toEqual({
      kind: 'milestone',
      title: 'Helga',
      content: '<p>Pralinen</p>',
      tag: 'oma-tag',
      future: 7,
    })
    expect(pages.byId.get(_id)?.title).toBe('Helga')
  }, 90000)

  it('has one page of its own for the keeper of the diary', async () => {
    const helga = await createHelga()
    expect(pages.me).toBeUndefined()
    await pages.update(helga._id, { self: true })
    expect(pages.me?._id).toBe(helga._id)

    const own = await pages.create({ kind: 'person', title: 'Me', content: '', self: true })
    expect(pages.me?._id).toBe(own._id)
    expect((await db.getPage(helga._id)).body).not.toHaveProperty('self')

    // As if another device had chosen another person in the meantime
    const stored = await db.getPage(helga._id)
    await db.putPage({ ...stored, body: { ...stored.body!, self: true } })
    await pages.load()
    expect(pages.me?._id).toBe([helga._id, own._id].sort()[0])

    await pages.update(pages.me!._id, { self: undefined })
    expect(pages.me).toBeUndefined()
  }, 90000)

  it('replaces and removes the picture', async () => {
    const { _id } = await createHelga()
    await pages.setCover(_id, picture(1, 2))
    const second = await pages.setCover(_id, picture(3, 4))
    expect(await bytes(await pages.getCover(second))).toEqual([3, 4])
    expect(Object.keys((await db.getPage(_id))._attachments!)).toHaveLength(1)

    const third = await pages.setCover(_id, null)
    expect(await pages.getCover(third)).toBeNull()
    expect((await db.getPage(_id))._attachments).toBeUndefined()
  }, 90000)

  it.each([false, true])(
    'collects entries by tag, oldest first (encrypted: %s)',
    async (encrypted) => {
      const plain = await entries.addEntry({ title: 'before', tags: ['oma-tag'], timestamp: 3000 })
      // Not migrated yet, so this one keeps its plain tag
      if (encrypted) await lock.enableEncryption(PASSPHRASE)
      const old = await entries.addEntry({ title: 'old', tags: ['a', 'oma-tag'], timestamp: 1000 })
      const other = await entries.addEntry({ title: 'other', tags: ['a'], timestamp: 2000 })

      const titles = async (tag: string) => (await pages.entriesWithTag(tag)).map((e) => e.title)
      expect(await titles('oma-tag')).toEqual(['old', 'before'])

      await entries.setTagOnEntries([other._id, old._id], 'oma-tag', true)
      expect(await titles('oma-tag')).toEqual(['old', 'other', 'before'])
      expect(await titles('a')).toEqual(['old', 'other'])

      await entries.setTagOnEntries([plain._id, old._id], 'oma-tag', false)
      expect(await titles('oma-tag')).toEqual(['other'])
      const counts = await pages.entriesByTag(['a', 'oma-tag', 'unused'])
      expect([...counts].map(([tag, refs]) => [tag, refs.length]).sort()).toEqual([
        ['a', 2],
        ['oma-tag', 1],
      ])
    },
    90000,
  )

  it('puts collections into others and shows their entries there', async () => {
    await lock.enableEncryption(PASSPHRASE)
    const make = (tag: string, partOf?: string[]) =>
      pages.create({ kind: 'other', title: tag, content: '', tag, partOf })
    const sports = await make('Sports')
    const diving = await make('Diving', [sports._id])
    const egypt = await make('Egypt')
    const malta = await make('Malta')
    const add = (title: string, tags: string[], timestamp: number) =>
      entries.addEntry({ title, tags, timestamp })
    await add('course', ['Diving'], 3000)
    await add('reef', ['Egypt', 'Diving'], 2000)
    await add('wreck', ['Malta'], 1000)

    await pages.setPagesIn(diving._id, [egypt._id, malta._id])
    await pages.load()
    const titles = async (id: string) => {
      const tags = pages.tagsWithin(pages.byId.get(id)!)
      return (await pages.entriesWithTag(...tags)).map((e) => e.title)
    }
    expect(await titles(diving._id)).toEqual(['wreck', 'reef', 'course'])
    expect(await titles(sports._id)).toEqual(['wreck', 'reef', 'course'])
    expect(await titles(egypt._id)).toEqual(['reef'])
    const tagged = await pages.entriesByTag(pages.tags)
    expect(pages.entriesOn(pages.byId.get(sports._id)!, tagged)).toHaveLength(3)
    expect(pages.idsAround([malta._id])).toEqual(new Set([malta._id, diving._id, sports._id]))

    // While locked, a hidden collection doesn't tell where it belongs
    await pages.update(malta._id, { restricted: true })
    expect(await titles(diving._id)).toEqual(['reef', 'course'])

    // Two devices can make a circle without knowing of each other
    await pages.update(sports._id, { partOf: [egypt._id] })
    expect(await titles(egypt._id)).toEqual(['reef', 'course'])

    await pages.setPagesIn(diving._id, [malta._id])
    expect(pages.byId.get(egypt._id)).not.toHaveProperty('partOf')
    expect(pages.byId.get(malta._id)?.partOf).toEqual([diving._id])

    // Merging keeps what was inside
    await pages.renameTag('Diving', 'Egypt')
    expect(pages.byId.get(malta._id)?.partOf).toEqual([egypt._id])
    expect(pages.byId.get(egypt._id)?.partOf).toEqual([sports._id])
  }, 90000)

  it('removes a tag from all its entries and the filter', async () => {
    // Written before encryption, so its tag is still stored plain
    await entries.addEntry({ title: 'one', tags: ['typo', 'x'], timestamp: 1000 })
    await lock.enableEncryption(PASSPHRASE)
    await entries.addEntry({ title: 'two', tags: ['typo'], timestamp: 2000 })
    entries.setTagFilter(['typo', 'x'])

    await pages.removeTag('typo')

    expect((await pages.entriesByTag(['typo', 'x'])).get('typo')).toBeUndefined()
    expect(await pages.entriesWithTag('x')).toMatchObject([{ title: 'one', tags: ['x'] }])
    expect(entries.allTags).toEqual(['x'])
    expect(entries.filterTags).toEqual(['x'])
  }, 90000)

  it('renames a tag on the page and its entries', async () => {
    const { _id } = await createHelga()
    // Written before encryption, so its tag is still stored plain
    await entries.addEntry({ title: 'one', tags: ['oma-tag', 'x'], timestamp: 1000 })
    await lock.enableEncryption(PASSPHRASE)
    await entries.addEntry({ title: 'both', tags: ['Helga', 'oma-tag'], timestamp: 2000 })
    await entries.addEntry({ title: 'merged', tags: ['Helga'], timestamp: 3000 })
    const steps: number[][] = []

    await pages.renameTag('oma-tag', 'Helga', {
      onProgress: (done, total) => steps.push([done, total]),
    })

    expect(pages.byId.get(_id)?.tag).toBe('Helga')
    const found = await pages.entriesWithTag('Helga')
    expect(found.map((e) => [e.title, e.tags])).toEqual([
      ['one', ['Helga', 'x']],
      ['both', ['Helga']],
      ['merged', ['Helga']],
    ])
    expect(await pages.entriesWithTag('oma-tag')).toEqual([])
    expect(steps).toEqual([
      [0, 2],
      [1, 2],
    ])
  }, 90000)

  it('keeps the old tag on the page when renaming stops halfway, and can finish', async () => {
    const { _id } = await createHelga()
    await entries.addEntry({ title: 'one', tags: ['oma-tag'], timestamp: 1000 })
    await entries.addEntry({ title: 'two', tags: ['oma-tag'], timestamp: 2000 })
    const stop = vi.spyOn(entries, 'renameTagOnEntries').mockImplementationOnce(async (ids) => {
      await entries.updateEntry(ids[0], { tags: ['Helga'] })
      throw new Error('stopped')
    })
    await expect(pages.renameTag('oma-tag', 'Helga')).rejects.toThrow('stopped')
    expect(pages.byId.get(_id)?.tag).toBe('oma-tag')
    stop.mockRestore()

    await pages.renameTag('oma-tag', 'Helga')
    expect((await pages.entriesWithTag('Helga')).map((e) => e.title)).toEqual(['one', 'two'])
  }, 90000)

  it('merges two people when a tag is renamed to one that belongs to the other', async () => {
    const helga = await createHelga()
    await pages.update(helga._id, { restricted: true, details: [{ label: 'Likes', value: 'tea' }] })
    await pages.setCover(helga._id, picture(5, 6))
    const other = await pages.create({
      kind: 'person',
      title: 'Helga Maier',
      content: '<p>Neighbour</p>',
      tag: 'Helga',
      died: '2020',
    })
    await lock.enableEncryption(PASSPHRASE)
    await entries.addEntry({ title: 'one', tags: ['oma-tag'], timestamp: 1000 })
    await entries.addEntry({ title: 'two', tags: ['Helga'], timestamp: 2000 })

    expect(await pages.renameTag('oma-tag', 'Helga')).toBe(other._id)

    await pages.load()
    expect(pages.pages).toHaveLength(1)
    const merged = pages.byId.get(other._id)!
    expect(merged).toMatchObject({
      title: 'Helga Maier',
      tag: 'Helga',
      content: '<p>Neighbour</p><p>Pralinen</p>',
      born: '1941-03-02',
      died: '2020',
      restricted: true,
      details: [{ label: 'Likes', value: 'tea' }],
    })
    expect(await bytes(await pages.getCover(merged))).toEqual([5, 6])
    expect((await pages.entriesWithTag('Helga')).map((e) => e.title)).toEqual(['one', 'two'])
  }, 90000)

  it('does not merge a person into a journey', async () => {
    await createHelga()
    await pages.create({ kind: 'journey', title: 'Rome', content: '', tag: 'Rome' })
    const { _id } = await entries.addEntry({ title: 'one', tags: ['oma-tag'], timestamp: 1000 })
    await expect(pages.renameTag('oma-tag', 'Rome')).rejects.toThrow()
    expect((await db.getEntry(_id)).tags).toEqual(['oma-tag'])
    expect(pages.pages).toHaveLength(2)
  }, 90000)

  it('renames a tag without a page into one that has a page', async () => {
    const { _id } = await createHelga()
    await entries.addEntry({ title: 'one', tags: ['Omi'], timestamp: 1000 })
    expect(await pages.renameTag('Omi', 'oma-tag')).toBe(_id)
    expect((await pages.entriesWithTag('oma-tag')).map((e) => e.title)).toEqual(['one'])
    expect(entries.allTags).toEqual(['oma-tag'])
  }, 90000)

  it('encrypts pages with the entries, and decrypts them when it is turned off', async () => {
    const { _id } = await createHelga()
    await pages.setCover(_id, picture(5, 6))
    await lock.enableEncryption(PASSPHRASE)
    expect(await entries.countUnencryptedEntries()).toBe(1)
    expect(await entries.encryptAllEntries()).toEqual({ processed: 1, failed: [] })
    expect(await entries.countUnencryptedEntries()).toBe(0)

    const stored = JSON.stringify(await db.getPage(_id))
    for (const word of SECRET_WORDS) expect(stored).not.toContain(word)
    const page = pages.byId.get(_id)!
    expect(page.title).toBe('Oma Helga')
    expect(await bytes(await pages.getCover(page))).toEqual([5, 6])

    await pages.update(_id, { content: '<p>neu</p>' })
    expect((await db.getPage(_id)).body).toBeUndefined()

    expect(await entries.decryptAllEntries()).toEqual({ processed: 1, failed: [] })
    await lock.disableEncryption()
    await pages.load()
    const plain = await db.getPage(_id)
    expect(plain.sealed).toBeUndefined()
    expect(plain.body?.content).toBe('<p>neu</p>')
    expect(await bytes(await pages.getCover(pages.byId.get(_id)!))).toEqual([5, 6])
  }, 90000)

  it('drops everything on lock and reads it again after unlock', async () => {
    await lock.enableEncryption(PASSPHRASE)
    const { _id } = await createHelga()
    await pages.ensureLoaded()
    lock.lock()
    expect(pages.pages).toEqual([])

    await lock.unlock('1234')
    await pages.ensureLoaded()
    expect(pages.byId.get(_id)?.title).toBe('Oma Helga')
  }, 90000)

  it('neither shows nor overwrites encrypted pages without the keys', async () => {
    await lock.enableEncryption(PASSPHRASE)
    const { _id } = await createHelga()
    const before = await db.getPage(_id)
    lock.keyring = null
    await pages.load()
    expect(pages.pages).toEqual([])
    expect(pages.unreadableCount).toBe(1)
    await expect(pages.update(_id, { title: 'x' })).rejects.toBeInstanceOf(EncryptionLockedError)
    await expect(createHelga()).rejects.toBeInstanceOf(EncryptionLockedError)
    expect(await db.getPage(_id)).toEqual(before)
  }, 90000)

  it('is part of a backup, and restores into an encrypted diary', async () => {
    const { _id } = await createHelga()
    await pages.setCover(_id, picture(7, 8))
    await lock.enableEncryption('another passphrase here')
    const sink = new BlobSink()
    expect(await entries.exportBackup(sink)).toBe(0)

    await settle(entries)
    await db.reset()
    await start()
    await lock.setPin('1234')
    await lock.unlock('1234')
    await lock.enableEncryption(PASSPHRASE)
    const result = { restored: 0, skipped: 0 }
    expect(await entries.restoreBackup(sink.result(), 'another passphrase here')).toEqual({ ...result, pages: 1 })

    expect((await db.getPage(_id)).body).toBeUndefined()
    const page = pages.byId.get(_id)!
    expect(page).toMatchObject({ title: 'Oma Helga', born: '1941-03-02', tag: 'oma-tag' })
    expect(await bytes(await pages.getCover(page))).toEqual([7, 8])

    // Restoring again leaves the existing page alone
    expect(await entries.restoreBackup(sink.result(), 'another passphrase here')).toEqual({ ...result, pages: 0 })
  }, 90000)

  it('stays out of the timeline when it arrives through sync', async () => {
    const entry = await entries.addEntry({ title: 'day', timestamp: 1000 })
    const { _id } = await createHelga()
    await entries.loadEntries()
    const docs = [(await db.getPage(_id)) as unknown as Entry]
    await entries.sync({ direction: 'pull', change: { docs } })
    expect(entries.entryIndex.map((e) => e.id)).toEqual([entry._id])
    expect(entries.entries.map((e) => e._id)).toEqual([entry._id])
  }, 90000)

  it('keeps the unsaved form of a page across a lock', async () => {
    const { _id } = await createHelga()
    const drafts = useDraftsStore()
    const page = { kind: 'person', details: [{ label: 'Mag', value: 'Tee' }] }
    const unregister = drafts.register(_id, () => ({ entryId: _id, title: 'Helga', page }))
    lock.lock()
    unregister()
    await lock.unlock('1234')
    expect(drafts.takeLandingRoute()).toEqual({
      name: 'page',
      params: { id: _id.slice('pages/'.length) },
    })
    expect(drafts.take(_id)).toMatchObject({ title: 'Helga', page })
  }, 90000)
})
