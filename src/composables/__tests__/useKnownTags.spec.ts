import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { generate } from 'xksuid'
import { nextTick } from 'vue'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Page } from '@/types/page'
import { useKnownTags } from '../useKnownTags'

vi.mock('@/services/db', () => ({
  default: {
    onSyncChange: vi.fn(),
    getAllTags: vi.fn(async () => [
      { name: 'Work', count: 9, latest: 1000 },
      { name: 'Anna', count: 3, latest: 3000 },
      { name: 'Rome', count: 1, latest: 2000 },
    ]),
  },
}))

describe('useKnownTags', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('lists the most used or the last used tags first', async () => {
    await useEntriesStore().loadAllTags()
    expect(useKnownTags().names.value).toEqual(['Work', 'Anna', 'Rome'])
    expect(useKnownTags('recent').names.value).toEqual(['Anna', 'Rome', 'Work'])
  })

  it('counts a tag just added to an old entry as recent', async () => {
    const entries = useEntriesStore()
    entries.tagAddedAt.set('Rome', Date.now())
    await entries.loadAllTags()
    expect(useKnownTags('recent').names.value[0]).toBe('Rome')
  })

  it('puts a new collection without entries where it was made', async () => {
    await useEntriesStore().loadAllTags()
    usePagesStore().pages = [
      { _id: `pages/${generate()}`, kind: 'journey', title: 'Oslo', tag: 'Oslo' },
      { _id: 'pages/unreadable', kind: 'other', title: 'Odd', tag: 'Odd' },
    ] as Page[]
    expect(useKnownTags('recent').names.value).toEqual(['Oslo', 'Anna', 'Rome', 'Work', 'Odd'])
    expect(useKnownTags().names.value.slice(3)).toEqual(['Oslo', 'Odd'])
  })

  it('does not offer the tag of a locked collection, but still knows it', async () => {
    const entries = useEntriesStore()
    await entries.loadAllTags()
    const setTagFilter = vi.spyOn(entries, 'setTagFilter').mockImplementation(async () => {})
    entries.filterTags = ['Anna', 'Rome']
    const lock = useLockStore()
    lock.entriesUnlocked = true
    usePagesStore().pages = [
      { _id: `pages/${generate()}`, kind: 'person', title: 'Anna', tag: 'Anna', restricted: true },
    ] as Page[]
    const known = useKnownTags()
    const offered = () => known.tags.value.map((t) => t.name)
    await nextTick()
    expect(offered()).toContain('Anna')
    expect(setTagFilter).not.toHaveBeenCalled()

    lock.entriesUnlocked = false
    await nextTick()
    expect(offered()).toEqual(['Work', 'Rome'])
    expect(known.names.value).toContain('Anna')
    // Nor does the filter go on naming it
    expect(setTagFilter).toHaveBeenCalledWith(['Rome'])
  })
})
