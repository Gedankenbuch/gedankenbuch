import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Entry } from '../../types'

const route = { value: { name: 'timeline' } }
const push = vi.fn(async () => {})
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ currentRoute: route, push }),
}))

import { localDateKey } from '@/utils/localDate'
import EntryCalendar from '../EntryCalendar.vue'
import { useEntriesStore } from '../../stores/entries'
import { useLockStore } from '../../stores/lock'

const at = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour).getTime()

function setup() {
  const store = useEntriesStore()
  store.$patch({
    entryIndex: [
      { id: 'dec', timestamp: at(2023, 12, 5) },
      { id: 'late', timestamp: at(2023, 5, 31, 20) },
      { id: 'early', timestamp: at(2023, 5, 31, 0) },
      { id: 'feb', timestamp: at(2023, 2, 10) },
      { id: 'old', timestamp: at(2020, 3, 1) },
    ],
    indexLoaded: true,
    indexFullyLoaded: true,
  })
  vi.spyOn(store, 'getEntriesForMonth').mockResolvedValue([])
  const jump = vi.spyOn(store, 'jumpToEntry').mockResolvedValue()
  const add = vi.spyOn(store, 'addEntry').mockResolvedValue({ _id: 'new' } as Entry)
  const wrapper = mount(EntryCalendar, { props: { showControls: true } })
  const month = () =>
    ['calendar-year', 'calendar-month']
      .map((t) => (wrapper.get(`[data-test="${t}"]`).element as HTMLSelectElement).value)
      .join('-')
  const pick = async (year: number, m: number) => {
    await wrapper.get('[data-test="calendar-year"]').setValue(year)
    await wrapper.get('[data-test="calendar-month"]').setValue(m)
  }
  return { store, jump, add, wrapper, month, pick }
}

describe('EntryCalendar.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: at(2024, 1, 31) })
    setActivePinia(createPinia())
    route.value.name = 'timeline'
    push.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('steps one month at a time and stays within the diary', async () => {
    const { wrapper, month, pick } = setup()
    expect(month()).toBe('2024-1')
    expect(wrapper.get('[aria-label="Next month"]').attributes('disabled')).toBeDefined()
    await pick(2023, 3)
    await wrapper.get('[aria-label="Next month"]').trigger('click')
    expect(month()).toBe('2023-4')
    await wrapper.get('[data-test="calendar-year"]').setValue(2020)
    expect(month()).toBe('2020-4')
    await wrapper.get('[aria-label="Previous month"]').trigger('click')
    expect(month()).toBe('2020-3')
    expect(wrapper.get('[aria-label="Previous month"]').attributes('disabled')).toBeDefined()
  })

  it('marks days by the local date and jumps to the newest entry of a day', async () => {
    const { wrapper, jump, add, pick } = setup()
    await pick(2023, 5)
    const day = wrapper.get('[data-day="2023-05-31"]')
    expect(day.attributes('data-count')).toBe('2')
    await day.trigger('click')
    await flushPromises()
    expect(jump).toHaveBeenCalledWith('late')
    expect(add).not.toHaveBeenCalled()
    expect(wrapper.emitted('navigate')).toHaveLength(1)
  })

  it('opens the timeline when a day is picked on another page', async () => {
    route.value.name = 'settings'
    const { wrapper, pick } = setup()
    await pick(2023, 2)
    await wrapper.get('[data-day="2023-02-10"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('navigate')).toHaveLength(1))
    expect(push).toHaveBeenCalledWith({ name: 'timeline' })
  })

  it('adds one entry when an empty day is clicked twice', async () => {
    const { store, wrapper, add, pick } = setup()
    await pick(2023, 5)
    const day = wrapper.get('[data-day="2023-05-02"]')
    void day.trigger('click')
    void day.trigger('click')
    await flushPromises()
    expect(add).toHaveBeenCalledTimes(1)
    expect(localDateKey(add.mock.calls[0][0].timestamp!)).toBe('2023-05-02')
    expect(add.mock.calls[0][0].timeUnknown).toBe(true)
    expect(store.editRequestId).toBe('new')
  })

  it('stays on the month browsed to until the timeline reaches another month', async () => {
    const { store, month, pick } = setup()
    store.entries = [
      { _id: 'late', timestamp: at(2023, 5, 31, 20) },
      { _id: 'early', timestamp: at(2023, 5, 31, 0) },
      { _id: 'feb', timestamp: at(2023, 2, 10) },
    ] as Entry[]
    store.setActiveEntry('late')
    await flushPromises()
    expect(month()).toBe('2023-5')
    await pick(2020, 3)
    store.setActiveEntry('early')
    await flushPromises()
    expect(month()).toBe('2020-3')
    store.setActiveEntry('feb')
    await flushPromises()
    expect(month()).toBe('2023-2')
  })

  it('shows what was written on this day, in the timeline', async () => {
    route.value.name = 'gallery'
    push.mockImplementationOnce(async () => {
      route.value.name = 'timeline'
    })
    const { wrapper } = setup()
    const show = vi.spyOn(useLockStore(), 'setShowOnThisDay')
    await wrapper.get('[data-test="on-this-day"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('navigate')).toHaveLength(1))
    expect(push).toHaveBeenCalledWith({ name: 'timeline' })
    expect(show).toHaveBeenCalledWith(true)
  })
})
