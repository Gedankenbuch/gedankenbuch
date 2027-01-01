import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { GedankenbuchDatabase } from '../db'
const db = new GedankenbuchDatabase(`test-${Math.random().toString(36).slice(2)}`)
import type { Entry } from '../../types'

describe('Database Indexes', () => {
  const testEntries: Entry[] = [
    {
      _id: 'entries/test-1',
      date: new Date(1705334400000).toISOString(),
      timestamp: 1705334400000, // Jan 15, 2024
      title: 'Test Entry 1',
      content: 'This is a test entry',
      wordCount: 5,
      favorite: true,
      location: { latitude: 40, longitude: -70, address: 'Location 1' },
    },
    {
      _id: 'entries/test-2',
      date: new Date(1705420800000).toISOString(),
      timestamp: 1705420800000, // Jan 16, 2024
      title: 'Test Entry 2',
      content: 'This is another test entry',
      wordCount: 6,
      favorite: false,
      location: { latitude: 41, longitude: -71, address: 'Location 2' },
    },
    {
      _id: 'entries/test-3',
      date: new Date(1705507200000).toISOString(),
      timestamp: 1705507200000, // Jan 17, 2024
      title: 'Test Entry 3',
      content: 'This is a third test entry',
      wordCount: 6,
      favorite: true,
    },
  ]

  beforeEach(async () => {
    // Reset database and add test data
    await db.reset()

    // Add test entries
    for (const entry of testEntries) {
      await db.addEntry(entry)
    }
  })

  afterEach(async () => {
    // Clean up after each test
    await db.reset()
  })

  it('includes entries from before 1970 and finds milestones', async () => {
    const old = { ...testEntries[0], _id: 'entries/old', milestone: true, tags: ['family'] }
    await db.addEntry({ ...old, timestamp: Date.UTC(1951, 4, 2) })
    await db.addEntry({ ...old, _id: 'entries/older', timestamp: Date.UTC(1948, 0, 1) })
    await db.addEntry({ ...old, _id: 'entries/new', timestamp: Date.UTC(2025, 0, 1) })
    await db.addEntry({ ...old, _id: 'entries/unmarked', milestone: false })

    const index = await db.getEntryIndex()
    expect(index).toHaveLength(7)
    expect(index.slice(-2).map((e) => e.id)).toEqual(['entries/old', 'entries/older'])
    // The index is read in batches
    const rest = await db.getEntryIndex(false, false, [], 10, Date.UTC(1951, 4, 2))
    expect(rest.map((e) => e.id)).toEqual(['entries/older'])
    expect(await db.listTaggedEntries()).toHaveLength(4)

    const milestones = await db.getMilestones()
    expect(milestones.map((e) => e._id)).toEqual(['entries/new', 'entries/old', 'entries/older'])
  })

  it('keeps the list of tagged entries up to date', async () => {
    const tagged = async (from = db) =>
      Object.fromEntries((await from.listTaggedEntries()).map((e) => [e.id.slice(8), e.tags]))
    // More than are read or saved at once
    const many = Array.from({ length: 510 }, (_, i) => ({
      ...testEntries[0],
      _id: `entries/many-${i}`,
      tags: ['Norway'],
    }))
    await Promise.all(many.map((e) => db.addEntry(e)))
    expect(Object.keys(await tagged())).toHaveLength(510)

    // Tagged, tag changed, tag removed, date changed, deleted
    await db.updateEntry('entries/test-1', { tags: ['Oslo'] })
    await db.updateEntry('entries/many-0', { tags: ['Oslo'] })
    await db.updateEntry('entries/many-1', { tags: [] })
    await db.updateEntry('entries/many-2', { timestamp: 5, restricted: true })
    await db.deleteEntry('entries/many-3')
    const now = await tagged()
    expect(Object.keys(now)).toHaveLength(509)
    expect(now).toMatchObject({ 'test-1': ['Oslo'], 'many-0': ['Oslo'] })
    expect(now).not.toHaveProperty('many-1')
    expect(now).not.toHaveProperty('many-3')
    expect((await db.listTaggedEntries()).find((e) => e.id === 'entries/many-2')).toMatchObject({
      timestamp: 5,
      restricted: true,
    })

    // Built again from the entries, it is the same
    await db.compact()
    expect(await tagged()).toEqual(now)
    await db.reset()
    expect(await tagged()).toEqual({})
  })

  it('should query entries by timestamp in descending order', async () => {
    const result = await db.getEntriesPageByTimestamp(10)

    expect(result.entries).toHaveLength(3)
    expect(result.entries[0]._id).toBe('entries/test-3') // Newest first
    expect(result.entries[1]._id).toBe('entries/test-2')
    expect(result.entries[2]._id).toBe('entries/test-1') // Oldest last
    expect(result.hasMore).toBe(false)
  })

  it('should filter entries by favorites using indexes', async () => {
    const result = await db.getEntriesByFavorite(true)

    expect(result).toHaveLength(2)
    expect(result[0]._id).toBe('entries/test-3') // Newest favorite first
    expect(result[1]._id).toBe('entries/test-1')

    // Verify all returned entries are favorites
    result.forEach((entry) => {
      expect(entry.favorite).toBe(true)
    })
  })

  it('should filter non-favorites using indexes', async () => {
    const result = await db.getEntriesByFavorite(false)

    expect(result).toHaveLength(1)
    expect(result[0]._id).toBe('entries/test-2')
    expect(result[0].favorite).toBe(false)
  })

  it('should paginate entries with favorites filter', async () => {
    // Test with limit=1 to ensure we can see pagination behavior
    const result = await db.getEntriesPageByTimestamp(1, undefined, true)

    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]._id).toBe('entries/test-3') // Newest favorite
    expect(result.hasMore).toBe(true) // There's still entries/test-1 as another favorite

    // Verify all returned entries are favorites
    result.entries.forEach((entry) => {
      expect(entry.favorite).toBe(true)
    })
  })

  it('should handle pagination with timestamp cursor', async () => {
    // Get first page
    const firstPage = await db.getEntriesPageByTimestamp(2)
    expect(firstPage.entries).toHaveLength(2)
    expect(firstPage.hasMore).toBe(true)
    expect(firstPage.lastTimestamp).toBeDefined()

    // Get second page using cursor
    const secondPage = await db.getEntriesPageByTimestamp(2, firstPage.lastTimestamp)
    expect(secondPage.entries).toHaveLength(1)
    expect(secondPage.hasMore).toBe(false)
    expect(secondPage.entries[0]._id).toBe('entries/test-1') // Oldest entry
  })

  it('should retrieve only entries with locations', async () => {
    const entries = await db.getEntriesWithLocation()
    expect(entries).toHaveLength(2)
    expect(entries.map((e) => e._id).sort()).toEqual(['entries/test-1', 'entries/test-2'])
  })

  it('should return all entries with locations even beyond default limit', async () => {
    await db.reset()
    const manyEntries = Array.from({ length: 30 }, (_, i) => ({
      _id: `entries/limit-${i}`,
      timestamp: 1705420800000 + i,
      date: new Date(1705420800000 + i).toISOString(),
      title: `Entry ${i}`,
      content: 'x',
      wordCount: 1,
      favorite: false,
      location: { latitude: i, longitude: i, address: `Loc ${i}` },
    }))
    for (const entry of manyEntries) {
      await db.addEntry(entry)
    }
    const result = await db.getEntriesWithLocation()
    expect(result).toHaveLength(30)
  })
})
