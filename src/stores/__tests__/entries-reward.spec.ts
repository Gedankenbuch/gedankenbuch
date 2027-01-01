import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useEntriesStore } from '../entries'
import type { Entry, EntryUpdatedEvent } from '../../types'
import { useEventBus } from '@vueuse/core'
import { ENTRY_UPDATED_EVENT } from '../../types'

const mockDbEntries: Entry[] = []

vi.mock('../../services/db', () => ({
  default: {
    addEntry: vi.fn(async (entry: Entry) => {
      mockDbEntries.push(entry)
      return { ...entry, _id: 'generated-id' } // mock return with ID
    }),
    updateEntry: vi.fn(async (id: string, changes: Partial<Entry>) => {
      const index = mockDbEntries.findIndex((e) => e._id === id)
      if (index !== -1) {
        mockDbEntries[index] = { ...mockDbEntries[index], ...changes }
        return mockDbEntries[index]
      }
      throw new Error('Entry not found')
    }),
    getEntry: vi.fn(async (id: string) => mockDbEntries.find((e) => e._id === id) as Entry),
    addAttachment: vi.fn(async (id: string, file: File) => {
      const index = mockDbEntries.findIndex((e) => e._id === id)
      if (index === -1) return
      const entry = mockDbEntries[index]
      if (!entry._attachments) entry._attachments = {}
      entry._attachments[file.name] = { content_type: file.type, data: file }
    }),
    deleteEntry: vi.fn(),
    getAllDates: vi.fn(async () => []),
    getAllTags: vi.fn(async () => []),
    getEntryIndex: vi.fn(async () => []),
    // getEntriesByIds: vi.fn(async (ids: string[]) => mockDbEntries.filter(e => ids.includes(e._id))),
    onSyncChange: vi.fn(),
    getLanguage: vi.fn(async () => 'en'),
    saveLanguage: vi.fn(async () => {}),
  },
}))

describe('Entries Reward Logic', () => {
  beforeEach(() => {
    mockDbEntries.length = 0
    setActivePinia(createPinia())
  })

  it('emits event when entry is updated', async () => {
    const store = useEntriesStore()
    const bus = useEventBus<EntryUpdatedEvent>(ENTRY_UPDATED_EVENT)
    let eventPayload: EntryUpdatedEvent | null = null
    bus.on((e) => {
      eventPayload = e
    })

    // 1. Create incomplete entry
    const entry = {
      _id: '1',
      content: 'Short',
      date: new Date().toISOString(),
      timestamp: Date.now(),
      wordCount: 1,
    } as Entry
    mockDbEntries.push(entry)
    store.entries = [entry] // Force populate store

    // 2. Update entry
    await store.updateEntry('1', { content: 'Updated' })

    // 3. Verify event emitted
    expect(eventPayload).not.toBeNull()
    expect(eventPayload!.entry.content).toBe('Updated')
  })
})
