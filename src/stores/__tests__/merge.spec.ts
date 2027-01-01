/** Merging entries against the real (in-memory) PouchDB: nothing may get lost, whatever fails. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PouchDB from 'pouchdb'
import { createPinia, setActivePinia } from 'pinia'
import db from '@/services/db'
import type { Entry } from '@/types'
import { decryptEntry, EntryChangedError, useEntriesStore } from '../entries'
import { useLockStore } from '../lock'
import { settle } from './settle'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const formatDay = () => 'another day'
const AUDIO = [1, 2, 3, 4, 5]
const OTHER_AUDIO = [9, 8, 7]

describe.each([false, true])('merging entries, encrypted: %s', (encrypted) => {
  let entries: ReturnType<typeof useEntriesStore>
  let text: string
  let audio: string
  let bystander: string

  const addAudio = (id: string, bytes: number[]) =>
    entries.uploadEntryAudio(id, new File([new Uint8Array(bytes)], 'memo.mp3', { type: 'audio/mpeg' }))
  const read = async (id: string) => {
    const { view, attachments } = await entries.readFullEntry(id)
    const files: Record<string, number[]> = {}
    for (const { name, data } of attachments) {
      files[name] = [...new Uint8Array(await data.arrayBuffer())]
    }
    const { title, content, tags, restricted } = view
    return { title, content, tags, restricted, files }
  }
  const seen = async (...ids: string[]): Promise<Entry[]> =>
    Promise.all((await db.getEntriesByIds(ids)).map(decryptEntry))

  beforeEach(async () => {
    await db.reset()
    setActivePinia(createPinia())
    const lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
    if (encrypted) {
      await lock.setPin('1234')
      expect(await lock.unlock('1234')).toBe(true)
      await lock.enableEncryption('correct horse battery staple')
    }
    const now = new Date(2019, 4, 3, 12).getTime()
    const add = async (fields: Parameters<typeof entries.addEntry>[0]) =>
      (await entries.addEntry(fields))._id
    bystander = await add({ title: 'Other', content: '<p>other</p>', timestamp: now + 5000 })
    text = await add({ title: 'Interview', content: '<p>secret</p>', tags: ['x'], timestamp: now })
    audio = await add({ title: '', tags: ['y'], restricted: true, timestamp: now - 60000 })
    await addAudio(text, OTHER_AUDIO)
    await addAudio(audio, AUDIO)
    await entries.loadEntries()
    await entries.ensureEntryIndexFullyLoaded()
  }, 90000)

  afterEach(async () => {
    vi.restoreAllMocks()
    await settle(entries)
  })

  it('makes one entry with everything, and can take it back exactly', async () => {
    const before = [await read(text), await read(audio)]
    const result = await entries.mergeEntries(await seen(text, audio), text, formatDay)
    expect(result.remaining).toEqual([])
    const id = result.merged._id
    expect((await db.listEntryIds()).sort()).toEqual([bystander, id].sort())
    expect(entries.entries.map((e) => e._id)).toEqual([bystander, id])
    expect(entries.entryIndex.map((e) => e.id)).toEqual([bystander, id])
    expect(entries.visibleRangeEnd).toBe(2)

    expect(await read(id)).toEqual({
      title: 'Interview',
      content: '<p>secret</p>',
      tags: ['x', 'y'],
      restricted: true,
      files: { 'memo.mp3': OTHER_AUDIO, 'memo-2.mp3': AUDIO },
    })
    const stored = JSON.stringify(await db.getEntry(id))
    for (const word of ['secret', 'Interview', 'memo']) {
      expect(stored.includes(word)).toBe(!encrypted)
    }
    // Later changes work as on any entry
    await entries.updateEntry(id, { favorite: false })

    // It was changed, so undoing keeps it
    expect(await entries.undoMerge(result)).toBe(false)
    expect(await db.listEntryIds()).toHaveLength(4)
    expect([await read(text), await read(audio)]).toEqual(before)
  })

  it('removes the merged entry when it is undone', async () => {
    const before = [await read(text), await read(audio)]
    const result = await entries.mergeEntries(await seen(text, audio), audio, formatDay)
    expect(await entries.undoMerge(result)).toBe(true)
    expect((await db.listEntryIds()).sort()).toEqual([bystander, text, audio].sort())
    expect([await read(text), await read(audio)]).toEqual(before)
    expect(entries.entries.map((e) => e._id)).toEqual([bystander, text, audio])
    expect(entries.visibleRangeEnd).toBe(3)
  })

  it('finishes an undo that failed halfway', async () => {
    const before = [await read(text), await read(audio)]
    const result = await entries.mergeEntries(await seen(text, audio), text, formatDay)
    const replace = db.replaceEntryDoc.bind(db)
    const spy = vi.spyOn(db, 'replaceEntryDoc')
    spy.mockImplementationOnce(replace).mockRejectedValueOnce(new Error('disk full'))
    await expect(entries.undoMerge(result)).rejects.toThrow('disk full')
    expect(await db.listEntryIds()).toContain(result.merged._id)
    expect(await entries.undoMerge(result)).toBe(true)
    expect([await read(text), await read(audio)]).toEqual(before)
  })

  it('changes nothing if the merged entry can not be saved', async () => {
    vi.spyOn(db, 'replaceEntryDoc').mockRejectedValueOnce(new Error('disk full'))
    const ids = await db.listEntryIds()
    await expect(
      entries.mergeEntries(await seen(text, audio), text, formatDay),
    ).rejects.toThrow('disk full')
    expect(await db.listEntryIds()).toEqual(ids)
  })

  it('keeps the old entries if a file was not stored correctly', async () => {
    const replace = db.replaceEntryDoc.bind(db)
    vi.spyOn(db, 'replaceEntryDoc').mockImplementationOnce(async (doc) => {
      const [name] = Object.keys(doc._attachments!)
      doc._attachments![name].data = new Blob([new Uint8Array(40)])
      return replace(doc)
    })
    const ids = await db.listEntryIds()
    await expect(entries.mergeEntries(await seen(text, audio), text, formatDay)).rejects.toThrow()
    expect(await db.listEntryIds()).toEqual(ids)
  })

  it('does not merge what was changed since it was shown', async () => {
    const shown = await seen(text, audio)
    await entries.updateEntry(audio, { title: 'New headline' })
    const ids = await db.listEntryIds()
    await expect(entries.mergeEntries(shown, text, formatDay)).rejects.toThrow(EntryChangedError)
    expect(await db.listEntryIds()).toEqual(ids)
  })

  it('keeps an entry that is changed during the merge', async () => {
    const remove = db.deleteEntryRevisions.bind(db)
    vi.spyOn(db, 'deleteEntryRevisions').mockImplementationOnce(async (list) => {
      await entries.updateEntry(audio, { title: 'Changed' })
      return remove(list)
    })
    const result = await entries.mergeEntries(await seen(text, audio), text, formatDay)
    expect(result.remaining).toEqual([audio])
    expect((await read(audio)).title).toBe('Changed')
    expect((await read(result.merged._id)).files['memo-2.mp3']).toEqual(AUDIO)
  })

  it('can be repeated after an interruption without doubling anything', async () => {
    vi.spyOn(db, 'deleteEntryRevisions').mockRejectedValueOnce(new Error('closed'))
    const first = await entries.mergeEntries(await seen(text, audio), text, formatDay)
    expect(first.remaining).toHaveLength(2)
    const once = await read(first.merged._id)

    const all = await seen(text, audio, first.merged._id)
    const second = await entries.mergeEntries(all, text, formatDay)
    expect(second.remaining).toEqual([])
    expect(await read(second.merged._id)).toEqual(once)
    expect(await db.listEntryIds()).toHaveLength(2)
  })

  it('reaches the server, and an entry changed on another device stays', async () => {
    const url = `merge-remote-${encrypted}-${Date.now()}`
    const inSync = async () => {
      const { onlyLocal, onlyRemote, differentRev } = await db.compareWithRemote()
      expect([onlyLocal, onlyRemote, differentRev]).toEqual([[], [], []])
    }
    db.startSync(url, '', '', () => {})
    await vi.waitFor(inSync, 5000)
    db.stopSync()

    // The other device wrote to the audio entry, but this one hasn't heard of it
    const server = new PouchDB<Entry>(url, { adapter: 'memory' })
    const { rev } = await server.put({ ...(await server.get(audio)), favorite: true })
    const result = await entries.mergeEntries(await seen(text, audio), text, formatDay)
    db.startSync(url, '', '', () => {})
    await vi.waitFor(async () => {
      await inSync()
      expect((await db.getEntry(audio))._rev).toBe(rev)
    }, 5000)
    db.stopSync()

    await expect(server.get(text)).rejects.toMatchObject({ status: 404 })
    expect(Object.keys((await server.get(result.merged._id))._attachments!)).toHaveLength(2)
    expect((await read(audio)).files['memo.mp3']).toEqual(AUDIO)
    await server.destroy()
  })
})
