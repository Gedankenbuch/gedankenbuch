import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import { editSession } from '@/utils/editSession'
import { useAddEntry } from '../useAddEntry'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ currentRoute: { value: { name: 'timeline' } }, push: vi.fn() }),
}))

describe('useAddEntry', () => {
  const now = new Date(2026, 11, 26, 0, 30, 15)

  beforeEach(() => {
    vi.useFakeTimers({ now })
    setActivePinia(createTestingPinia({ createSpy: vi.fn }))
    vi.mocked(useEntriesStore().addEntry).mockResolvedValue({ _id: 'entries/new' } as Entry)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('adds an entry for now and opens it for writing', async () => {
    const store = useEntriesStore()
    await useAddEntry()()
    expect(store.addEntry).toHaveBeenCalledWith(
      expect.objectContaining({ timestamp: now.getTime() }),
    )
    expect(store.editRequestId).toBe('entries/new')
  })

  it('adds an entry on another day without a time and opens it for writing', async () => {
    const store = useEntriesStore()
    await useAddEntry()('1994-06-14')
    expect(store.addEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        // At noon, and after those written earlier today
        timestamp: new Date(1994, 5, 14, 12, 0, 1, 200).getTime(),
        timeUnknown: true,
      }),
    )
    expect(store.editRequestId).toBe('entries/new')
  })

  it('adds nothing when the user goes on editing another entry', async () => {
    const store = useEntriesStore()
    vi.spyOn(editSession, 'leave').mockResolvedValue(false)
    await useAddEntry()('1994-06-14')
    expect(store.addEntry).not.toHaveBeenCalled()
  })
})
