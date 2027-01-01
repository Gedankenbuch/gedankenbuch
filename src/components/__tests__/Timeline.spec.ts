import { describe, it, expect, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import type { Entry } from '../../types'

vi.mock('vue-router', () => ({
  useRoute: () => ({
    hash: '',
  }),
  useRouter: () => ({
    push: vi.fn(),
    currentRoute: { value: { name: 'timeline' } },
  }),
}))

const addEntry = vi.fn().mockResolvedValue({ _id: '1' })
const loadEntries = vi.fn()
const loadMoreEntries = vi.fn()
const setActiveEntry = vi.fn()

const mockStore = reactive({
  addEntry,
  loadEntries,
  loadMoreEntries,
  setActiveEntry,
  entriesByDate: {} as Record<string, Entry[]>,
  entriesByMonth: {} as Record<string, Entry[]>,
  entries: [] as Entry[],
  activeEntryId: null as string | null,
  loading: false,
  error: null,
  hasMore: false,
  filterTags: [],
  favoritesOnly: false,
  lockedOnly: false,
  hideEntries: false,
  clearFilters: vi.fn(),
})

vi.mock('../../stores/entries', () => ({
  useEntriesStore: () => mockStore,
}))

const mockConfigStore = {
  timelineViewMode: 'list',
}

vi.mock('../../stores/config', () => ({
  useConfigStore: () => mockConfigStore,
}))

const mockLockStore = {
  showOnThisDay: false,
  setShowOnThisDay: vi.fn(),
}

vi.mock('../../stores/lock', () => ({
  useLockStore: () => mockLockStore,
}))

vi.mock('@/utils/overlayStack', () => ({
    overlayStack: {
        register: vi.fn(),
        unregister: vi.fn(),
    }
}))

// Import the mocked module to use in assertions
import { overlayStack } from '@/utils/overlayStack'

vi.mock('vue-router', () => ({
  useRoute: () => ({
    hash: '',
  }),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}))

import Timeline from '../Timeline.vue'
import { entryDomId } from '@/utils/entryDomId'

describe('Timeline.vue', () => {
  it('adds a new entry when button clicked', async () => {
    mockStore.entriesByDate = {}
    mockStore.entries = []
    const wrapper = shallowMount(Timeline, {
      global: { stubs: { DayContainer: true } },
    })
    await wrapper.find('button').trigger('click')
    expect(addEntry).toHaveBeenCalled()
  })

  it('shows no entries and no invitation to write until the diary is unlocked', async () => {
    mockStore.entries = [{ _id: '1', timestamp: 1, isEncrypted: true } as Entry]
    mockStore.entriesByDate = { '1970-01-01': mockStore.entries }
    mockStore.hideEntries = true
    const wrapper = shallowMount(Timeline, { global: { stubs: { DayContainer: true } } })
    expect(wrapper.find('day-container-stub').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)

    mockStore.hideEntries = false
    await wrapper.vm.$nextTick()
    expect(wrapper.find('day-container-stub').exists()).toBe(true)
  })

  it('navigates to next entry on Ctrl+ArrowRight', async () => {
    setActiveEntry.mockClear()
    const ts1 = new Date('2023-01-01T00:00:00Z').getTime()
    const ts2 = ts1 - 1
    mockStore.entries = [
      {
        _id: '1',
        date: new Date(ts1).toISOString(),
        timestamp: ts1,
        title: '',
        content: '',
        wordCount: 0,
      },
      {
        _id: '2',
        date: new Date(ts2).toISOString(),
        timestamp: ts2,
        title: '',
        content: '',
        wordCount: 0,
      },
    ]
    mockStore.entriesByDate = { '2023-01-01': mockStore.entries }
    mockStore.activeEntryId = '1'

    const wrapper = shallowMount(Timeline, {
      global: { stubs: { DayContainer: true } },
    })

    const el1 = document.createElement('div')
    el1.id = entryDomId('1')
    el1.scrollIntoView = vi.fn()
    const el2 = document.createElement('div')
    el2.id = entryDomId('2')
    el2.scrollIntoView = vi.fn()
    document.body.append(el1, el2)

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true }),
    )
    await wrapper.vm.$nextTick()

    expect(setActiveEntry).toHaveBeenCalledWith('2')
    expect(el2.scrollIntoView).toHaveBeenCalled()

    el1.remove()
    el2.remove()
  })

  it('opens the entry from the URL in the side panel in grid view', async () => {
    mockConfigStore.timelineViewMode = 'cards'
    const ts = new Date('2024-01-15T12:00:00Z').getTime()
    mockStore.entries = [
      { _id: 'entries/1', date: new Date(ts).toISOString(), timestamp: ts, title: '', content: '', wordCount: 0 },
    ]
    window.location.hash = '#' + entryDomId('entries/1')
    const wrapper = shallowMount(Timeline, { global: { stubs: { teleport: true, EntrySidePanel: false } } })
    await flushPromises()
    expect(wrapper.find('[data-test="side-panel"]').classes()).toContain('translate-x-0')
    wrapper.unmount()
    window.location.hash = ''
  })

  it('renders data-date attributes in grid view mode', async () => {
    mockConfigStore.timelineViewMode = 'grid'
    mockStore.entriesByMonth = {
      '2024-01': [
        {
          _id: '1',
          date: '2024-01-15T12:00:00.000Z',
          timestamp: new Date('2024-01-15T12:00:00.000Z').getTime(),
          title: 'Grid Entry',
          content: '',
          wordCount: 0,
        },
      ]
    }
    
    const wrapper = shallowMount(Timeline, {
      global: { stubs: { EntryCard: true, DayContainer: true } },
    })

    const cardStub = wrapper.findComponent({ name: 'EntryCard' })
    expect(cardStub.exists()).toBe(true)
    expect(cardStub.attributes('data-date')).toBe('2024-01-15')
    
    // Reset config
    mockConfigStore.timelineViewMode = 'list'
  })

  it('closes side panel when selected entry is deleted', async () => {
    mockConfigStore.timelineViewMode = 'cards'
    const entry = {
      _id: '100',
      timestamp: Date.now(),
      date: new Date().toISOString(),
      title: 'To be deleted',
      content: '',
      wordCount: 0,
    }
    mockStore.entries = [entry]
    mockStore.entriesByMonth = { '2024-01': [entry] }
    
    const wrapper = shallowMount(Timeline, {
      global: { 
          stubs: { 
              EntryCard: true, 
              DayContainer: true,
              Entry: true,
              DailyPrompt: true,
              OnThisDayModal: true,
              EntrySidePanel: false,
              Teleport: true
          } 
      },
    })
    
    // Force update
    await wrapper.vm.$nextTick()
    const cards = wrapper.findAllComponents({ name: 'EntryCard' })
    expect(cards.length).toBe(1)
    
    // Open side panel
    await cards[0].trigger('click')
    expect(overlayStack.register).toHaveBeenCalled()
    
    // Simulate deletion: empty the entries list
    mockStore.entries = []
    // This triggers the watcher because selectedEntry computation depends on mockStore.entries
    
    await wrapper.vm.$nextTick()
    
    expect(overlayStack.unregister).toHaveBeenCalled()
  })

  it('keeps the closed side panel out of reach of Tab and screen readers', async () => {
    mockConfigStore.timelineViewMode = 'cards'
    const entry = {
      _id: '200',
      timestamp: Date.now(),
      date: new Date().toISOString(),
      title: 'Panel entry',
      content: '',
      wordCount: 0,
    }
    mockStore.entries = [entry]
    mockStore.entriesByMonth = { '2024-01': [entry] }
    const wrapper = shallowMount(Timeline, {
      global: {
        stubs: { EntryCard: true, DayContainer: true, Entry: true, DailyPrompt: true, OnThisDayModal: true, EntrySidePanel: false, Teleport: true },
      },
    })
    const panel = () => wrapper.find('[data-test="side-panel"]')
    expect(panel().attributes('inert')).toBeDefined()

    await wrapper.findComponent({ name: 'EntryCard' }).trigger('click')
    await new Promise((r) => setTimeout(r, 0))
    expect(panel().attributes('inert')).toBeUndefined()

    // A click on the backdrop beside the panel closes it, on desktop too
    await wrapper.find('[data-test="side-panel-backdrop"]').trigger('click')
    await new Promise((r) => setTimeout(r, 0))
    expect(panel().attributes('inert')).toBeDefined()
    mockConfigStore.timelineViewMode = 'list'
  })
})
