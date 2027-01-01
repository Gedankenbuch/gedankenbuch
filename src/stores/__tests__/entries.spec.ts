import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useEntriesStore } from '../entries'
import db from '../../services/db'
import type { Entry } from '../../types'

const mockDbEntries: Entry[] = []

vi.mock('../../services/db', () => ({
  default: {
    addEntry: vi.fn(async (entry: Entry) => {
      mockDbEntries.push(entry)
    }),
    updateEntry: vi.fn(async (id: string, changes: Partial<Entry>) => {
      const index = mockDbEntries.findIndex((e) => e._id === id)
      mockDbEntries[index] = { ...mockDbEntries[index], ...changes }
      return mockDbEntries[index]
    }),
    deleteEntry: vi.fn(async (id: string) => {
      const index = mockDbEntries.findIndex((e) => e._id === id)
      if (index !== -1) mockDbEntries.splice(index, 1)
    }),
    getAllDates: vi.fn(async () =>
      Array.from(
        new Set(mockDbEntries.map((e) => new Date(e.timestamp).toISOString().split('T')[0])),
      ),
    ),
    getAllTags: vi.fn(async () =>
      Array.from(new Set(mockDbEntries.flatMap((e) => e.tags || []))).map((name) => ({
        name,
        count: 1,
        latest: 0,
      })),
    ),
    getEntry: vi.fn(async (id: string) => mockDbEntries.find((e) => e._id === id) as Entry),
    getEntryIndex: vi.fn(async (_favorites, _locked, _tags, _limit, before = Infinity) => {
      const sorted = mockDbEntries
        .filter((e) => e.timestamp < before)
        .sort((a, b) => b.timestamp - a.timestamp)
      return sorted.map((e) => ({ id: e._id, timestamp: e.timestamp }))
    }),
    getEntriesByIds: vi.fn(async (ids: string[]) => {
      return mockDbEntries.filter((e) => ids.includes(e._id))
    }),
    getEntriesBetweenTimestamps: vi.fn(async (start: number, end: number) =>
      mockDbEntries.filter((e) => e.timestamp >= start && e.timestamp <= end),
    ),
    getEntriesPageByTimestamp: vi.fn(async () => ({
      entries: [],
      lastTimestamp: null,
      hasMore: false,
    })),
    getEntriesPageAfterTimestamp: vi.fn(async () => ({
      entries: [],
      firstTimestamp: null,
      hasMore: false,
    })),
    onSyncChange: vi.fn(),
    hasEntries: vi.fn(async () => mockDbEntries.length > 0),
    getLanguage: vi.fn(async () => 'en'),
    saveLanguage: vi.fn(async () => {}),
  },
}))

describe('entries store actions', () => {
  beforeEach(() => {
    mockDbEntries.length = 0
    setActivePinia(createPinia())
  })

  it('adds a new entry', async () => {
    const store = useEntriesStore()
    await store.addEntry({ content: 'hello world' })
    expect(store.entries).toHaveLength(1)
    expect(store.entries[0].wordCount).toBe(2)
  })

  it('adds an entry without changing which part of the timeline is loaded', async () => {
    const store = useEntriesStore()
    const day = 86_400_000
    for (let i = 0; i < 30; i++) await store.addEntry({ timestamp: i * day, title: `${i}` })
    await store.jumpToEntry(store.entryIndex[0].id)
    const loaded = () => store.entries.map((e) => e._id)
    expect(store.visibleRangeEnd).toBe(21)

    await store.addEntry({ timestamp: -9 * day, milestone: true }, { show: false })
    expect(store.entryIndex.at(-1)?.timestamp).toBe(-9 * day)
    expect(loaded()).toEqual(store.visibleEntryIds)
    expect(loaded()).toHaveLength(21)

    await store.addEntry({ timestamp: 20.5 * day }, { show: false })
    expect(loaded()).toEqual(store.visibleEntryIds)
    expect(loaded()).toHaveLength(22)
  })

  describe('moving through a long diary', () => {
    const day = 86_400_000
    const start = new Date(2020, 0, 1, 12).getTime()

    async function longDiary() {
      for (let i = 0; i < 100; i++) {
        const timestamp = start + i * day
        mockDbEntries.push({
          _id: `e${i}`,
          date: new Date(timestamp).toISOString(),
          timestamp,
          title: `${i}`,
          content: '',
          wordCount: 0,
        })
      }
      const store = useEntriesStore()
      await store.loadEntries()
      store.indexFullyLoaded = true // the mock returns everything at once
      return store
    }
    const loaded = (store: ReturnType<typeof useEntriesStore>) => store.entries.map((e) => e._id)

    it('goes back to the newest entry from an old one', async () => {
      const store = await longDiary()
      await store.jumpToEntry('e10')
      expect(store.hasNewer).toBe(true)
      await store.showNewest()
      expect(store.entries[0]._id).toBe('e99')
      expect(store.hasNewer).toBe(false)
    })

    it('goes to the newest entry of the whole diary when it is filtered', async () => {
      const store = await longDiary()
      await store.setTextFilter({
        query: 'x',
        terms: ['x'],
        entries: [{ id: 'e5', timestamp: start + 5 * day, moment: start + 5 * day }],
      })
      expect(loaded(store)).toEqual(['e5'])
      await store.showNewest()
      expect(store.isFiltered).toBe(false)
      expect(store.entries[0]._id).toBe('e99')
    })

    it('shows what was asked for last, whichever finishes first', async () => {
      const store = await longDiary()
      const getEntries = vi.mocked(db.getEntriesByIds)
      let finish = () => {}
      getEntries.mockClear()
      getEntries.mockImplementationOnce(async (ids) => {
        await new Promise<void>((resolve) => (finish = resolve))
        return mockDbEntries.filter((e) => ids.includes(e._id))
      })
      const slow = store.jumpToEntry('e10')
      await vi.waitFor(() => expect(getEntries).toHaveBeenCalled())
      await store.showNewest()
      finish()
      await slow
      expect(store.entries[0]._id).toBe('e99')
      expect(loaded(store)).toEqual(store.visibleEntryIds)
      expect(store.loading).toBe(false)
    })

    it('loads the entries around one added far from the loaded ones', async () => {
      const store = await longDiary()
      const added = await store.addEntry({ timestamp: start + 10.5 * day })
      expect(loaded(store)).toContain(added._id)
      expect(loaded(store)).toEqual(store.visibleEntryIds)
      expect(store.entries.length).toBeLessThan(50)
    })

    it.each([1994, 1965])('shows an entry written for %i with its neighbours', async (year) => {
      const store = await longDiary()
      const all = store.entryIndex
      // Only the first part of the index is there yet
      store.entryIndex = all.slice(0, 30)
      store.visibleRangeStart = 10
      store.visibleRangeEnd = 30
      store.indexFullyLoaded = false
      setTimeout(() => {
        const known = new Set(store.entryIndex.map((e) => e.id))
        store.entryIndex = [...store.entryIndex, ...all.filter((e) => !known.has(e.id))].sort(
          (a, b) => b.timestamp - a.timestamp,
        )
        store.indexFullyLoaded = true
      }, 20)

      const timestamp = new Date(year, 5, 14, 12).getTime()
      const added = await store.addEntry({ timestamp })
      expect(mockDbEntries.find((e) => e._id === added._id)?.timestamp).toBe(timestamp)
      expect(store.entries.slice(-2).map((e) => e._id)).toEqual(['e0', added._id])
      expect(loaded(store)).toEqual(store.visibleEntryIds)
    })

    it('does not read all tags again on each jump', async () => {
      const store = await longDiary()
      await vi.waitFor(() => expect(store.tagsLoaded).toBe(true))
      vi.mocked(db.getAllTags).mockClear()
      await store.jumpToEntry('e10')
      await store.showNewest()
      expect(db.getAllTags).not.toHaveBeenCalled()
    })
  })

  it('updates an entry', async () => {
    const store = useEntriesStore()
    const entry = await store.addEntry({ content: 'hello' })
    await store.updateEntry(entry._id, { content: 'updated text' })
    expect(store.entries[0].content).toBe('updated text')
    expect(store.entries[0].wordCount).toBe(2)
  })

  it('remembers when an entry was written and what was changed later', async () => {
    const store = useEntriesStore()
    const day = Date.parse('2020-05-01T10:00:00Z')
    const { _id, createdAt } = await store.addEntry({ timestamp: day, timeUnknown: true })
    expect(Date.now() - createdAt!).toBeLessThan(5000)
    // Marks and unchanged text aren't edits
    await store.toggleFavorite(_id)
    await store.updateEntry(_id, { milestone: true, content: '' })
    expect(store.entries[0]).toMatchObject({ createdAt, timeUnknown: true })
    expect(store.entries[0].modifiedAt).toBeUndefined()
    await store.updateEntry(_id, { content: 'text' })
    expect(store.entries[0].modifiedAt).toBeGreaterThanOrEqual(createdAt!)
    // A chosen time is one that is known
    await store.updateEntry(_id, { timestamp: day })
    expect(store.entries[0].timeUnknown).toBeUndefined()
    expect(store.entries[0].createdAt).toBe(createdAt)
  })

  it('keeps both changes when an entry is updated twice at once', async () => {
    const store = useEntriesStore()
    const { _id } = await store.addEntry({ content: 'hello' })
    await Promise.all([
      store.updateEntry(_id, { title: 'header' }),
      store.toggleFavorite(_id),
      store.updateEntry(_id, { content: 'text' }),
    ])
    expect(mockDbEntries[0]).toMatchObject({ title: 'header', favorite: true, content: 'text' })
    expect(store.entries[0]).toMatchObject({ title: 'header', favorite: true, content: 'text' })
  })

  it('stars an entry that is not loaded in the timeline', async () => {
    const store = useEntriesStore()
    const { _id } = await store.addEntry({ content: 'hello' })
    store.entries = []
    await store.toggleFavorite(_id)
    expect(mockDbEntries[0].favorite).toBe(true)
  })

  it('still saves after a failed update', async () => {
    const store = useEntriesStore()
    const { _id } = await store.addEntry({ content: 'hello' })
    vi.mocked(db.updateEntry).mockRejectedValueOnce(new Error('disk full'))
    const failed = store.updateEntry(_id, { title: 'lost' })
    const next = store.updateEntry(_id, { title: 'kept' })
    await expect(failed).rejects.toThrow('disk full')
    await next
    expect(store.entries[0].title).toBe('kept')
  })

  it('deletes an entry', async () => {
    const store = useEntriesStore()
    const entry = await store.addEntry({ content: 'temp entry' })
    await store.deleteEntry(entry._id)
    expect(store.entries).toHaveLength(0)
  })

  it('sets and clears active entry', async () => {
    const store = useEntriesStore()
    const entry = await store.addEntry({ content: 'hello' })
    store.setActiveEntry(entry._id)
    expect(store.activeEntry?._id).toBe(entry._id)
    store.clearActiveEntry()
    expect(store.activeEntry).toBeNull()
  })

  it('adds an entry with location', async () => {
    const store = useEntriesStore()
    await store.addEntry({
      content: 'here',
      location: { latitude: 1, longitude: 2, address: 'a', name: 'b' },
    })
    expect(store.entries[0].location?.latitude).toBe(1)
  })

  it('toggles favorite on an entry', async () => {
    const store = useEntriesStore()
    const entry = await store.addEntry({ content: 'fav me' })
    await store.toggleFavorite(entry._id)
    expect(store.entries[0].favorite).toBe(true)
    await store.toggleFavorite(entry._id)
    expect(store.entries[0].favorite).toBe(false)
  })

  it('manages entry tags', async () => {
    const store = useEntriesStore()
    const entry = await store.addEntry({ content: 'tagged', tags: ['life'] })
    expect(store.entries[0].tags).toContain('life')
    await store.updateEntry(entry._id, { tags: ['life', 'diary'] })
    expect(store.entries[0].tags).toContain('diary')
  })

  it('overwrites entries when jumping to a specific entry', async () => {
    const store = useEntriesStore()
    const ts2025 = new Date('2025-01-01').getTime()
    const ts2014 = new Date('2014-12-01').getTime()
    const ts2015 = new Date('2015-01-01').getTime()
    const ts201502 = new Date('2015-02-01').getTime()

    // Pre-populate mock DB with older entries around 2015
    mockDbEntries.push(
      { _id: 'e2014', date: '2014-12-01', timestamp: ts2014, title: '', content: '', wordCount: 0 },
      { _id: 'e2015', date: '2015-01-01', timestamp: ts2015, title: '', content: '', wordCount: 0 },
      {
        _id: 'e201502',
        date: '2015-02-01',
        timestamp: ts201502,
        title: '',
        content: '',
        wordCount: 0,
      },
    )

    // Existing timeline has a future entry
    await store.addEntry({ timestamp: ts2025, content: 'future' })
    expect(store.entries).toHaveLength(1)

    await store.jumpToEntry('e2015')
    // With 40 entries range (±20), and only 4 total entries in existence,
    // we expect ALL entries to be loaded now, including the future one.
    expect(store.entries.map((e) => e.timestamp)).toEqual([ts2025, ts201502, ts2015, ts2014])
  })

  it('scans for images incrementally', async () => {
    const store = useEntriesStore()
    const now = Date.now()

    // Add 10 entries, every even one has an image
    for (let i = 0; i < 10; i++) {
      const entry: Entry = {
        _id: `e${i}`,
        timestamp: now - i * 1000,
        date: new Date(now - i * 1000).toISOString(),
        title: `Entry ${i}`,
        content: '',
        wordCount: 0,
      }
      if (i % 2 === 0) {
        entry._attachments = {
          'img.jpg': { content_type: 'image/jpeg', data: new Blob([]) },
        }
      }
      await db.addEntry(entry)
    }

    // First scan, should find first 3 images (limit scan for test)
    // entryIndex is sorted desc (newest first).
    // e0 (img), e1, e2 (img), e3, e4 (img), e5, e6 (img), e7, e8 (img), e9
    const { entries, nextIndex } = await store.scanForImages(0, 3)

    // The scanner processes the full batch of 50 (or 10 here), so it finds all 5 images
    expect(entries).toHaveLength(5)
    expect(entries[0]._id).toBe('e0')
    expect(entries[1]._id).toBe('e2')
    expect(entries[2]._id).toBe('e4')
    expect(entries[3]._id).toBe('e6')
    expect(entries[4]._id).toBe('e8')

    expect(nextIndex).toBe(10)
  })

  it('loads entry index in multiple batches', async () => {
    const store = useEntriesStore()
    const now = Date.now()

    // 150 entries total
    for (let i = 0; i < 150; i++) {
      mockDbEntries.push({
        _id: `entries/${i}`,
        timestamp: now - i,
        date: new Date(now - i).toISOString(),
        title: `Entry ${i}`,
        content: '',
        wordCount: 0,
      })
    }

    // Mock getEntryIndex to simulate batches
    // batch 1: 100 entries, hasMore: true
    // batch 2: 50 entries, hasMore: false
    vi.spyOn(db, 'getEntryIndex').mockImplementation(async (_f, _l, _t, limit, lastTs) => {
      let sorted = [...mockDbEntries].sort((a, b) => b.timestamp - a.timestamp)
      if (lastTs !== undefined) {
        sorted = sorted.filter((e) => e.timestamp < lastTs)
      }
      const batchLimit = limit || 100
      const batch = sorted.slice(0, batchLimit)

      return batch.map((e) => ({ id: e._id, timestamp: e.timestamp }))
    })

    vi.useFakeTimers()
    const refreshPromise = store.refreshEntryIndex()
    await refreshPromise

    // After first call, we should have 100 entries
    expect(store.entryIndex).toHaveLength(100)
    expect(store.indexLoaded).toBe(true)
    expect(store.indexFullyLoaded).toBe(false)

    // Trigger fillIndex (scheduled via setTimeout)
    await vi.runAllTimersAsync()

    expect(store.entryIndex).toHaveLength(150)
    expect(store.indexFullyLoaded).toBe(true)

    vi.useRealTimers()
  })

  it('shows the entries when something else reloads the index meanwhile', async () => {
    const store = useEntriesStore()
    await store.addEntry({ content: 'one', tags: ['trip'], timestamp: Date.now() })
    await store.addEntry({ content: 'two', tags: ['trip'], timestamp: Date.now() - 1000 })

    store.filterTags = ['trip']
    store.resetIndexState()
    // The second reload finishes last
    const index = mockDbEntries.map((e) => ({ id: e._id, timestamp: e.timestamp }))
    vi.mocked(db.getEntryIndex)
      .mockResolvedValueOnce(index)
      .mockImplementationOnce(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50))
        return index
      })
    // Such as the calendar, which needs the index as well
    await Promise.all([store.loadEntries(), store.ensureEntryIndexLoaded()])

    expect(store.entryIndex).toHaveLength(2)
    expect(store.entries).toHaveLength(2)
  })

  it('lists an entry once if it syncs while the index is loading', async () => {
    const store = useEntriesStore()
    const { _id } = await store.addEntry({ content: 'one', timestamp: Date.now() - 5000 })
    await store.addEntry({ content: 'two', timestamp: Date.now() })
    const doc = await db.getEntry(_id)

    store.resetIndexState()
    const loading = store.loadEntries()
    await store.sync({ direction: 'push', change: { docs: [doc] } })
    await loading

    expect(store.entryIndex).toHaveLength(2)
    expect(store.entryIndex[1].id).toBe(_id)
  })

  it('checks for entries efficiently', async () => {
    const store = useEntriesStore()
    expect(await store.checkHasEntries()).toBe(false)
    await store.addEntry({ content: 'test' })
    expect(await store.checkHasEntries()).toBe(true)
  })

  it('resets entry index on fresh refresh', async () => {
    const store = useEntriesStore()
    const now = Date.now()

    // Initial state: 1 entry
    const entryAData = {
      timestamp: now - 1000,
      date: new Date(now - 1000).toISOString(),
      title: 'Entry A',
      content: '',
      wordCount: 0,
    }
    const createdA = await store.addEntry(entryAData) // This adds to DB and updates store
    const idA = createdA._id

    // Verify initial state
    expect(store.entryIndex).toHaveLength(1)
    expect(store.entryIndex[0].id).toBe(idA)

    // Simulate Sync: Add Entry B (newer) to DB directly (bypassing store actions)
    const entryB: Entry = {
      _id: 'entries/entryB', // For direct DB add we can specify ID
      timestamp: now,
      date: new Date(now).toISOString(),
      title: 'Entry B',
      content: '',
      wordCount: 0,
    }
    await db.addEntry(entryB)

    // Verify store hasn't seen it yet
    expect(store.entryIndex).toHaveLength(1)

    // Now call refreshEntryIndex (as sync would)
    await store.refreshEntryIndex()

    // Expect index to be [Entry B, Entry A]
    expect(store.entryIndex[0].id).toBe('entries/entryB')
    expect(store.entryIndex[1].id).toBe(idA)
  })

  it('sync updates index incrementally', async () => {
    const store = useEntriesStore()
    const now = Date.now()

    // Initial state: Entry A
    const entryAData = {
      timestamp: now - 1000,
      content: 'Entry A',
    }
    const createdA = await store.addEntry(entryAData)
    const idA = createdA._id

    expect(store.entryIndex).toHaveLength(1)

    // Simulate incoming sync change for Entry B (newer)
    const entryB: Entry = {
      _id: 'entries/entryB',
      timestamp: now,
      date: new Date(now).toISOString(),
      title: 'Entry B',
      content: '',
      wordCount: 0,
      tags: [],
      favorite: false,
      restricted: false,
    }

    const change = {
      direction: 'pull' as const,
      change: {
        docs: [entryB],
      },
    }

    await store.sync(change)

    // Expect index to have B then A
    expect(store.entryIndex).toHaveLength(2)
    expect(store.entryIndex[0].id).toBe('entries/entryB')
    expect(store.entryIndex[1].id).toBe(idA)
  })
})
