import { describe, it, expect, vi, beforeEach } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import BottomActionBar from '../BottomActionBar.vue'
import { pinSetupOpen } from '@/composables/useLockDiary'

const push = vi.fn()
const showNewest = vi.hoisted(() => vi.fn())
const addEntry = vi.hoisted(() => vi.fn())

vi.mock('@/composables/useShowNewest', () => ({ useShowNewest: () => showNewest }))
vi.mock('@/composables/useAddEntry', () => ({ useAddEntry: () => addEntry }))
const search = vi.hoisted(() => ({ toggleSearch: vi.fn(), isFiltered: { value: false } }))
vi.mock('@/composables/useSearchPanel', async () => {
  const { computed } = await import('vue')
  return {
    useSearchPanel: () => ({
      toggleSearch: search.toggleSearch,
      isFiltered: computed(() => search.isFiltered.value),
    }),
  }
})
const currentRoute = { value: { name: 'timeline' } }

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push,
    currentRoute,
  }),
  useRoute: () => currentRoute.value,
}))

const lockStore = vi.hoisted(() => ({ lock: vi.fn(), hasPin: true }))
vi.mock('../../stores/lock', () => ({ useLockStore: () => lockStore }))
vi.mock('../../stores/pages', () => ({ usePagesStore: () => ({ me: undefined }) }))
vi.mock('../../stores/backup', () => ({
  useBackupStore: () => ({ running: false, state: 'off' }),
}))
const config = vi.hoisted(() => ({ syncEnabled: false, syncStatus: 'paused' }))
vi.mock('../../stores/config', () => ({ useConfigStore: () => config }))

describe('BottomActionBar.vue', () => {
  beforeEach(() => {
    currentRoute.value.name = 'timeline'
    push.mockReset()
  })

  it('toggles calendar overlay on timeline', async () => {
    const wrapper = shallowMount(BottomActionBar)
    const calendarBtn = wrapper.find('[data-test="calendar-button"]')
    expect(wrapper.findComponent({ name: 'CalendarOverlay' }).exists()).toBe(
      false,
    )
    await calendarBtn.trigger('click')
    expect(wrapper.findComponent({ name: 'CalendarOverlay' }).exists()).toBe(
      true,
    )
    await calendarBtn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent({ name: 'CalendarOverlay' }).exists()).toBe(
      false,
    )
  })

  it('goes to the newest entry, also from within the timeline', async () => {
    const wrapper = shallowMount(BottomActionBar)
    await wrapper.find('[data-test="calendar-button"]').trigger('click')
    await wrapper.find('[data-test="timeline-button"]').trigger('click')
    await vi.waitFor(() => expect(showNewest).toHaveBeenCalledTimes(1))
    expect(wrapper.findComponent({ name: 'CalendarOverlay' }).exists()).toBe(false)
  })

  it('toggles mobile menu when G button is pressed', async () => {
    const wrapper = shallowMount(BottomActionBar)
    const gButton = wrapper.find('[data-test="toggle-menu"]')
    await gButton.trigger('click')
    expect(wrapper.findComponent({ name: 'MobileMenu' }).exists()).toBe(true)
    await gButton.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent({ name: 'MobileMenu' }).exists()).toBe(false)
  })

  it('leads back to the timeline from the open menu', async () => {
    currentRoute.value.name = 'gallery'
    showNewest.mockClear()
    const wrapper = shallowMount(BottomActionBar)
    await wrapper.find('[data-test="toggle-menu"]').trigger('click')
    await wrapper.find('[data-test="timeline-button"]').trigger('click')
    expect(wrapper.findComponent({ name: 'MobileMenu' }).exists()).toBe(false)
    await vi.waitFor(() => expect(showNewest).toHaveBeenCalledOnce())
  })

  it('marks the page on show, and what is open above the bar', async () => {
    const wrapper = shallowMount(BottomActionBar)
    const marked = () => wrapper.findAll('[aria-current="page"]').map((b) => b.attributes('data-test'))
    expect(marked()).toEqual(['timeline-button'])
    await wrapper.find('[data-test="calendar-button"]').trigger('click')
    expect(wrapper.find('[data-test="calendar-button"]').attributes('aria-expanded')).toBe('true')
  })

  it('shows a red dot on the logo once sync has stopped', () => {
    const dot = '[data-test="trouble-dot"]'
    expect(shallowMount(BottomActionBar).find(dot).exists()).toBe(false)
    config.syncStatus = 'error'
    expect(shallowMount(BottomActionBar).find(dot).exists()).toBe(true)
    config.syncStatus = 'paused'
  })

  it('locks the diary, or offers to set a PIN when there is none', async () => {
    const button = shallowMount(BottomActionBar).find('[data-test="lock-button"]')
    await button.trigger('click')
    expect(lockStore.lock).toHaveBeenCalledOnce()
    expect(pinSetupOpen.value).toBe(false)

    lockStore.hasPin = false
    await button.trigger('click')
    expect(lockStore.lock).toHaveBeenCalledOnce()
    expect(pinSetupOpen.value).toBe(true)
  })

  it('opens search and collections', async () => {
    const wrapper = shallowMount(BottomActionBar)
    await wrapper.find('[data-test="search-button"]').trigger('click')
    expect(search.toggleSearch).toHaveBeenCalledOnce()
    await wrapper.find('[data-test="collections-button"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'collections' })
  })

  it('marks search while a filter hides entries', () => {
    const marker = '[data-test="search-filtered"]'
    expect(shallowMount(BottomActionBar).find(marker).exists()).toBe(false)
    search.isFiltered.value = true
    expect(shallowMount(BottomActionBar).find(marker).exists()).toBe(true)
    search.isFiltered.value = false
  })

  it('adds an entry for now, like the other buttons', async () => {
    const wrapper = shallowMount(BottomActionBar)
    const button = wrapper.find('[data-test="new-entry-button"]')
    expect(button.exists()).toBe(true)
    expect(button.text()).toContain('New')
    await button.trigger('click')
    // No day: the click event must not be taken for one
    expect(addEntry).toHaveBeenCalledExactlyOnceWith()
  })
})
