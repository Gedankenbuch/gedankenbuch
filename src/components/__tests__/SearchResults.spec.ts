import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const search = reactive({
  query: 'x',
  shortFilter: null as 'open' | 'kept' | null,
  keptCount: 0,
  setShortOk: vi.fn().mockResolvedValue(undefined),
  progress: null as { done: number; total: number } | null,
  failed: false,
  ready: true,
  matches: [] as unknown[],
  hasHiddenEntries: false,
  unreadableCount: 0,
  getResults: (limit: number) => search.matches.slice(0, limit),
})
const setEntriesUnlocked = vi.fn()

vi.mock('@/stores/search', () => ({ useSearchStore: () => search, SHORT_MAX_WORDS: 10 }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => ({ setEntriesUnlocked }) }))

import SearchResults from '../SearchResults.vue'

const result = (id: string) => ({
  id,
  timestamp: 0,
  title: [{ text: 'Title', match: false }],
  snippet: [
    { text: '<b>a</b> ', match: false },
    { text: 'hit', match: true },
  ],
  locked: false,
  words: 1,
  hasPicture: false,
  hasAudio: false,
})

describe('SearchResults', () => {
  it('shows matches as text and emits the chosen entry', async () => {
    search.matches = [result('entries/1')]
    const wrapper = mount(SearchResults)
    const row = wrapper.get('[data-test="search-result"]')
    expect(row.get('mark').text()).toBe('hit')
    expect(row.text()).toContain('<b>a</b>')
    await row.trigger('click')
    expect(wrapper.emitted('open')).toEqual([['entries/1']])
    await wrapper.get('[data-test="search-read"]').trigger('click')
    expect(wrapper.emitted('read')).toHaveLength(1)
  })

  it('shows long result lists in steps', async () => {
    search.matches = Array.from({ length: 70 }, (_, i) => result(`entries/${i}`))
    const wrapper = mount(SearchResults)
    expect(wrapper.findAll('[data-test="search-result"]')).toHaveLength(50)
    await wrapper.get('[data-test="search-more"]').trigger('click')
    expect(wrapper.findAll('[data-test="search-result"]')).toHaveLength(70)
    expect(wrapper.find('[data-test="search-more"]').exists()).toBe(false)
  })

  it('offers to include locked entries', async () => {
    search.hasHiddenEntries = true
    const wrapper = mount(SearchResults)
    await wrapper.get('[data-test="search-unlock"]').trigger('click')
    expect(setEntriesUnlocked).toHaveBeenCalledWith(true)
  })

  it('marks a short entry as fine and takes it back', async () => {
    search.matches = [result('entries/1')]
    const wrapper = mount(SearchResults)
    expect(wrapper.find('[data-test="short-ok"]').exists()).toBe(false)

    search.shortFilter = 'open'
    await flushPromises()
    await wrapper.get('[data-test="short-ok"]').trigger('click')
    await flushPromises()
    expect(search.setShortOk).toHaveBeenLastCalledWith('entries/1', true)
    expect(wrapper.emitted('open')).toBeUndefined()

    await wrapper.get('[data-test="short-undo"]').trigger('click')
    await flushPromises()
    expect(search.setShortOk).toHaveBeenLastCalledWith('entries/1', false)
    expect(wrapper.find('[data-test="short-undo"]').exists()).toBe(false)

    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    search.setShortOk.mockRejectedValueOnce(new Error('full'))
    await wrapper.get('[data-test="short-ok"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="short-undo"]').exists()).toBe(false)
    search.shortFilter = null
  })
})
