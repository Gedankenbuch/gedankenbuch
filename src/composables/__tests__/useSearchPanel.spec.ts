import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchPanel } from '../useSearchPanel'

const h = vi.hoisted(() => ({
  route: { value: { name: 'timeline' } },
  push: vi.fn(),
  entries: { searchOpen: false, isFiltered: false },
}))

vi.mock('vue-router', () => ({ useRouter: () => ({ currentRoute: h.route, push: h.push }) }))
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => h.entries }))

describe('useSearchPanel', () => {
  beforeEach(() => {
    h.push.mockReset()
    h.route.value.name = 'timeline'
    h.entries.searchOpen = false
  })

  it('opens and closes search on the timeline', async () => {
    const { toggleSearch } = useSearchPanel()
    await toggleSearch()
    expect(h.entries.searchOpen).toBe(true)
    await toggleSearch()
    expect(h.entries.searchOpen).toBe(false)
    expect(h.push).not.toHaveBeenCalled()
  })

  it('shows search from another page, also when it was left open', async () => {
    h.route.value.name = 'collections'
    h.entries.searchOpen = true
    await useSearchPanel().toggleSearch()
    expect(h.entries.searchOpen).toBe(true)
    expect(h.push).toHaveBeenCalledWith({ name: 'timeline' })
  })

  it('stays closed when leaving the page was cancelled', async () => {
    h.route.value.name = 'page'
    h.push.mockResolvedValue(new Error('aborted'))
    await useSearchPanel().toggleSearch()
    expect(h.entries.searchOpen).toBe(false)
  })
})
