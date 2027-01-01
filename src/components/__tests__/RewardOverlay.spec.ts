import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useEventBus } from '@vueuse/core'
import RewardOverlay from '../RewardOverlay.vue'
import en from '@/i18n/locales/en.json'
import { ENTRY_UPDATED_EVENT, type Entry, type EntryUpdatedEvent } from '@/types'

const store = vi.hoisted(() => ({ entries: [] as unknown[], isFiltered: false }))
vi.mock('../../stores/entries', () => ({ useEntriesStore: () => store }))

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()
const entry = (timestamp: number, wordCount = 0) =>
  ({ _id: `e${timestamp}`, timestamp, wordCount, title: '', content: '' }) as Entry

async function finish(now: number, written = now) {
  vi.setSystemTime(now)
  const wrapper = mount(RewardOverlay, { global: { stubs: { Transition: false } } })
  useEventBus<EntryUpdatedEvent>(ENTRY_UPDATED_EVENT).emit({
    entry: entry(written, 50),
    before: entry(written),
  })
  await wrapper.vm.$nextTick()
  return wrapper.find('h1').exists() ? wrapper.find('h1').text() : null
}

describe('RewardOverlay', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    store.entries = [entry(at(18, 13), 50)]
    store.isFiltered = false
  })
  afterEach(() => {
    useEventBus(ENTRY_UPDATED_EVENT).reset()
    vi.useRealTimers()
  })

  it.each([
    ['yesterday', at(20, 8), at(20, 8)],
    ['yesterday', at(20, 8), at(19, 20)],
    ['now', at(20, 15), at(20, 15)],
    ['today', at(20, 21), at(20, 21)],
    ['today', at(21, 1), at(20, 23)],
  ] as const)('speaks about %s', async (about, now, written) => {
    expect(en.reward.phrases[about]).toContain(await finish(now, written))
  })

  it('welcomes back after a long time, unless a filter hides the entries since', async () => {
    store.entries = [entry(at(1, 13), 50)]
    expect(en.reward.phrases.back).toContain(await finish(at(20, 21)))
    store.isFiltered = true
    expect(en.reward.phrases.today).toContain(await finish(at(20, 21)))
  })

  it('stays away for entries about long ago', async () => {
    expect(await finish(at(20, 21), at(2, 12))).toBeNull()
  })
})
