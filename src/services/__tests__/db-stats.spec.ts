import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import db from '../db'
import type { Entry } from '../../types'
import { createPinia, setActivePinia } from 'pinia'
import { useStatsStore } from '../../stores/stats'


describe('Database statistics', () => {
  const entries: Entry[] = [
    {
      _id: 'entries/2023-01-01',
      timestamp: new Date('2023-01-01T12:00').getTime(),
      date: new Date('2023-01-01T12:00').toISOString(),
      title: 'E1',
      content: 'e1',
      wordCount: 1,
    },
    {
      _id: 'entries/2023-02-01',
      timestamp: new Date('2023-02-01T12:00').getTime(),
      date: new Date('2023-02-01T12:00').toISOString(),
      title: 'E2',
      content: 'e2',
      wordCount: 1,
    },
    {
      _id: 'entries/2024-03-01',
      timestamp: new Date('2024-03-01T12:00').getTime(),
      date: new Date('2024-03-01T12:00').toISOString(),
      title: 'E3',
      content: 'e3',
      wordCount: 1,
    },
    {
      _id: 'entries/2024-04-01',
      timestamp: new Date('2024-04-01T12:00').getTime(),
      date: new Date('2024-04-01T12:00').toISOString(),
      title: 'E4',
      content: '',
      wordCount: 0,
    },
  ]

  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.reset()
    for (const e of entries) {
      await db.addEntry(e)
    }
  })

  afterEach(async () => {
    await db.reset()
  })

  it('returns correct yearly counts', async () => {
    const store = useStatsStore()
    // stats store no longer relies on entries store
    await store.fetchStats()
    const counts = store.entriesPerYear
    expect(counts[2023]).toBe(2)
    expect(counts[2024]).toBe(2) // E3 + E4
  })

  it('returns correct monthly counts for a year', async () => {
    const store = useStatsStore()
    await store.fetchStats()
    const counts = store.getEntriesPerMonth(2023)
    expect(counts[1]).toBe(1)
    expect(counts[2]).toBe(1)
    expect(counts[3]).toBeUndefined()
  })
  
  it('counts entries with 0 word count', async () => {
    const store = useStatsStore()
    await store.fetchStats()
    const counts = store.entriesPerYear
    expect(counts[2024]).toBe(2) // Should include the 0 word count entry
  })

  it('includes entries written since the last visit', async () => {
    const store = useStatsStore()
    await store.fetchStats()
    const timestamp = new Date('2024-05-01').getTime()
    await db.addEntry({
      _id: 'entries/2024-05-01',
      timestamp,
      date: new Date(timestamp).toISOString(),
      title: 'E5',
      content: 'five words are in here',
      wordCount: 5,
    })
    await store.fetchStats()
    expect(store.totalEntries).toBe(5)
    expect(store.totalWords).toBe(8)
    expect(store.entriesPerYear[2024]).toBe(3)
  })
})
