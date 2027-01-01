import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import { editSession } from '@/utils/editSession'
import { useLockStore } from '@/stores/lock'
import HiddenCollections from '../HiddenCollections.vue'
import EntryViewSwitch from '../EntryViewSwitch.vue'
import LifeMonthEntries from '../LifeMonthEntries.vue'
import PageEntryViews from '../PageEntryViews.vue'

const { getEntriesByIds, updateGuard } = vi.hoisted(() => ({
  getEntriesByIds: vi.fn(),
  updateGuard: { run: (() => true) as (to: unknown, from: unknown) => unknown },
}))
vi.mock('@/services/db', () => ({ default: { getEntriesByIds, onSyncChange: vi.fn() } }))
vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  onBeforeRouteUpdate: (guard: typeof updateGuard.run) => (updateGuard.run = guard),
}))

const entry = (id: string, title = id) =>
  ({ _id: id, title, content: '', timestamp: 1, tags: [] }) as unknown as Entry

async function mountMonth(ids: string[]) {
  const wrapper = shallowMount(LifeMonthEntries, {
    props: { ids, name: 'July 2024' },
    global: { plugins: [i18n] },
  })
  await flushPromises()
  const titles = () =>
    wrapper
      .getComponent(PageEntryViews)
      .props('entries')
      .map((e: Entry) => e.title)
  return { wrapper, titles }
}

describe('LifeMonthEntries', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    editSession.end('b')
    Element.prototype.scrollIntoView = vi.fn()
    getEntriesByIds.mockImplementation(async (ids: string[]) => ids.map((id) => entry(id)))
  })

  it('shows the entries in full first and remembers another view', async () => {
    const { wrapper, titles } = await mountMonth(['b', 'a'])
    expect(titles()).toEqual(['b', 'a'])
    const view = () => wrapper.getComponent(PageEntryViews).props('view')
    expect(view()).toBe('full')
    wrapper.getComponent(EntryViewSwitch).vm.$emit('choose', 'grid')
    await flushPromises()
    expect(view()).toBe('grid')
    expect((await mountMonth(['a'])).wrapper.getComponent(PageEntryViews).props('view')).toBe(
      'grid',
    )
  })

  it('follows edits, and entries that leave the month', async () => {
    const { wrapper, titles } = await mountMonth(['b', 'a'])
    useEntriesStore().updateEntryInState('a', entry('a', 'Tagged'))
    await flushPromises()
    expect(titles()).toEqual(['b', 'Tagged'])
    await wrapper.setProps({ ids: ['b'] })
    await flushPromises()
    expect(titles()).toEqual(['b'])
  })

  it('keeps text that is being written, and asks before another month', async () => {
    const { wrapper, titles } = await mountMonth(['b'])
    editSession.start({ entryId: 'b', isDirty: () => true, close: vi.fn() })
    getEntriesByIds.mockImplementation(async (ids: string[]) =>
      ids.map((id) => entry(id, 'Synced')),
    )
    await wrapper.setProps({ ids: ['b', 'a'] })
    await flushPromises()
    expect(titles()).toEqual(['b', 'Synced'])

    const leave = vi.spyOn(editSession, 'leave').mockResolvedValue(false)
    const at = (month: string) => ({ query: { year: '2024', month } })
    expect(await updateGuard.run(at('7'), at('7'))).toBe(true)
    expect(leave).not.toHaveBeenCalled()
    expect(await updateGuard.run(at('8'), at('7'))).toBe(false)
    leave.mockRestore()
  })

  it('leaves out locked entries and tells how many', async () => {
    getEntriesByIds.mockImplementation(async (ids: string[]) =>
      ids.map((id) => ({ ...entry(id), restricted: id === 'b' })),
    )
    const { wrapper, titles } = await mountMonth(['b', 'a'])
    expect(titles()).toEqual(['a'])
    expect(wrapper.getComponent(HiddenCollections).props('entries')).toBe(1)
    useLockStore().entriesUnlocked = true
    await flushPromises()
    expect(titles()).toEqual(expect.arrayContaining(['a', 'b']))
    expect(wrapper.getComponent(HiddenCollections).props('entries')).toBe(0)
  })
})
