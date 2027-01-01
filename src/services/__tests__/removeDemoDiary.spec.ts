import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import db from '@/services/db'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { hasChangedSamples, removeDemoDiary } from '../demoDiary'

const exists = (read: Promise<unknown>) => read.then(() => true, () => false)

describe('removeDemoDiary', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('keeps what was edited, own entries and the collections that are still used', async () => {
    const entries = useEntriesStore()
    const pages = usePagesStore()
    const parent = await pages.create({ kind: 'topic', title: 'Hiking', content: '', tag: 'Hiking' })
    const child = await pages.create({
      kind: 'topic',
      title: 'Norway',
      content: '',
      tag: 'Norway',
      partOf: [parent._id],
    })
    const used = await pages.create({ kind: 'topic', title: 'Jonas', content: '', tag: 'Jonas' })
    const add = (title: string, tags: string[] = []) =>
      entries.addEntry({ title, content: 'Text', timestamp: Date.now(), tags })
    const plain = await add('Sample', ['Norway', 'Hiking'])
    const edited = await add('Edited sample')
    const own = await add('Own entry', ['Jonas'])
    await entries.updateEntry(edited._id, { content: 'My text' })

    await removeDemoDiary({
      [parent._id]: parent._rev!,
      [child._id]: child._rev!,
      [used._id]: used._rev!,
      [plain._id]: 0,
      [edited._id]: 0,
      'entries/deleted-before': 0,
    })

    expect(await exists(db.getEntry(plain._id))).toBe(false)
    expect(await exists(db.getEntry(edited._id))).toBe(true)
    expect(await exists(db.getEntry(own._id))).toBe(true)
    expect(pages.pages.map((p) => p.title)).toEqual(['Jonas'])
  })

  it('deletes edited samples too if asked to', async () => {
    const entries = useEntriesStore()
    const pages = usePagesStore()
    const page = await pages.create({ kind: 'topic', title: 'Hiking', content: '', tag: 'Hiking' })
    const entry = await entries.addEntry({ title: 'Sample', content: 'Text', timestamp: Date.now() })
    const samples = { [page._id]: page._rev!, [entry._id]: 0 }
    expect(await hasChangedSamples(samples)).toBe(false)

    await entries.updateEntry(entry._id, { content: 'My text' })
    await pages.update(page._id, { content: 'My text' })
    expect(await hasChangedSamples(samples)).toBe(true)
    await removeDemoDiary(samples, true)
    expect(await exists(db.getEntry(entry._id))).toBe(false)
    expect(pages.byId.has(page._id)).toBe(false)
  })
})
