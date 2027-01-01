import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { defineComponent, h, ref } from 'vue'
import { provideEntrySelection, type EntrySelection } from '@/composables/useEntrySelection'
import i18n from '@/i18n'
import db from '@/services/db'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import EntrySelectionBar from '../EntrySelectionBar.vue'
import EntryTick from '../EntryTick.vue'
import TagEntriesModal from '../TagEntriesModal.vue'
import TagModal from '../TagModal.vue'

const id = (n: number) => `entries/${n}`
const makeEntry = (n: number, tags: string[] = ['Trip']) =>
  ({ _id: id(n), timestamp: new Date(2025, 5, n, 12).getTime(), title: `Day ${n}`, tags }) as Entry

// jsdom doesn't have it
Element.prototype.scrollIntoView = vi.fn()

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  vi.restoreAllMocks()
})

function mountList(hasAll = true) {
  const entries = ref([1, 2, 3, 4, 5].map((n) => makeEntry(n)))
  let selection!: EntrySelection
  const List = defineComponent({
    setup() {
      selection = provideEntrySelection({
        order: () => entries.value.map((e) => e._id),
        hasAll: () => hasAll,
      })
      return () => [
        ...entries.value.map((entry) => h(EntryTick, { key: entry._id, entry })),
        h(EntrySelectionBar, { fixedTag: 'Trip' }),
      ]
    },
  })
  wrapper = mount(List, {
    global: {
      plugins: [i18n, createTestingPinia({ createSpy: vi.fn })],
      stubs: { TagEntriesModal: true },
    },
  })
  const tick = (n: number) => wrapper!.findAll('[data-test=entry-tick]')[n - 1]
  const ticked = () => [...selection.ids.value].sort()
  return { wrapper, entries, selection, tick, ticked }
}

describe('selecting entries', () => {
  it('ticks entries by tapping them, only while selecting', async () => {
    const { wrapper, selection, tick, ticked } = mountList()
    expect(wrapper.find('[data-test=entry-tick]').exists()).toBe(false)
    expect(wrapper.find('[data-test=selection-bar]').exists()).toBe(false)

    await selection.start(id(2))
    expect(ticked()).toEqual([id(2)])
    await tick(4).trigger('click')
    expect(tick(4).attributes('aria-checked')).toBe('true')
    await tick(2).trigger('click')
    expect(ticked()).toEqual([id(4)])

    await wrapper.get('[data-test=selection-cancel]').trigger('click')
    expect(wrapper.find('[data-test=entry-tick]').exists()).toBe(false)
    expect(ticked()).toEqual([])
  })

  it('ticks what lies between the first and the last', async () => {
    const { wrapper, selection, tick, ticked } = mountList()
    await selection.start(id(4))
    expect(wrapper.find('[data-test=selection-between]').exists()).toBe(false)
    await tick(2).trigger('click')
    await wrapper.get('[data-test=selection-between]').trigger('click')
    expect(ticked()).toEqual([id(2), id(3), id(4)])
    expect(wrapper.find('[data-test=selection-between]').exists()).toBe(false)
  })

  it('ticks all or none, unless the list is the whole diary', async () => {
    const { wrapper, selection, ticked } = mountList()
    await selection.start()
    expect(wrapper.get('[data-test=selection-tags]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-test=selection-all]').trigger('click')
    expect(ticked()).toHaveLength(5)
    await wrapper.get('[data-test=selection-all]').trigger('click')
    expect(ticked()).toHaveLength(0)
    wrapper.unmount()

    const diary = mountList(false)
    await diary.selection.start()
    expect(diary.wrapper.find('[data-test=selection-all]').exists()).toBe(false)
  })

  it('forgets an entry that leaves the list', async () => {
    const { entries, selection, ticked } = mountList()
    await selection.start()
    selection.toggleAll()
    entries.value = entries.value.slice(1)
    await flushPromises()
    expect(ticked()).toEqual([2, 3, 4, 5].map(id))
  })

  it('ends on Escape, and after tags were changed', async () => {
    const { wrapper, selection } = mountList()
    await selection.start(id(1))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(selection.active.value).toBe(false)

    await selection.start(id(1))
    const close = async (changed: boolean) => {
      await wrapper.get('[data-test=selection-tags]').trigger('click')
      wrapper.getComponent(TagEntriesModal).vm.$emit('close', changed)
      await flushPromises()
    }
    await close(false)
    expect(selection.active.value).toBe(true)
    await close(true)
    expect(selection.active.value).toBe(false)
  })
})

describe('TagEntriesModal', () => {
  async function mountModal(entries: Entry[], people: { title: string; tag: string }[] = []) {
    vi.spyOn(db, 'getEntriesByIds').mockResolvedValue(entries)
    wrapper = mount(TagEntriesModal, {
      props: { ids: entries.map((e) => e._id), fixedTag: 'Trip' },
      global: {
        plugins: [
          i18n,
          createTestingPinia({
            createSpy: vi.fn,
            initialState: {
              entries: { allTags: ['work', 'Trip', 'Anna'] },
              pages: {
                pages: people.map((p) => ({ ...p, _id: `pages/${p.tag}`, kind: 'person' })),
              },
            },
          }),
        ],
        stubs: { teleport: true },
      },
    })
    await flushPromises()
    await wrapper.get('input').trigger('focus')
    const setTag = vi.mocked(useEntriesStore().setTagOnEntries)
    return { wrapper, setTag, modal: wrapper.getComponent(TagModal) }
  }
  const trip = () => [makeEntry(1), makeEntry(2, ['Trip', 'Anna']), makeEntry(3)]

  it('offers tags of some entries first, and adds one only where it is missing', async () => {
    const { wrapper, setTag, modal } = await mountModal(trip())
    expect(modal.props('tags')).toEqual(['Trip'])
    const first = wrapper.get('li')
    expect(first.text()).toContain('Anna')
    expect(first.find('[data-test=tag-on-some]').exists()).toBe(true)
    await first.trigger('mousedown')
    await flushPromises()
    expect(setTag).toHaveBeenCalledWith([id(1), id(3)], 'Anna', true, expect.any(Function))
    expect(modal.props('tags')).toEqual(['Trip', 'Anna'])
  })

  it('takes a change back from the entries it changed, and no others', async () => {
    const { wrapper, setTag, modal } = await mountModal(trip())
    await wrapper.get('li').trigger('mousedown')
    await flushPromises()
    await wrapper.get('[data-test=tags-undo]').trigger('click')
    await flushPromises()
    expect(setTag).toHaveBeenLastCalledWith([id(1), id(3)], 'Anna', false, expect.any(Function))
    expect(modal.props('partial')?.get('Anna')).toBe(1)
    expect(wrapper.find('[data-test=tags-undo]').exists()).toBe(false)
  })

  it('finds a person by what they are called', async () => {
    const { wrapper, setTag } = await mountModal(trip(), [{ title: 'Dad', tag: 'Hans Meier' }])
    await wrapper.get('input').setValue('dad')
    await wrapper.get('[data-test=tag-add]').trigger('click')
    await flushPromises()
    expect(setTag.mock.lastCall?.slice(0, 3)).toEqual([[id(1), id(2), id(3)], 'Hans Meier', true])
  })

  it('adds nothing, but still closes, when several people are called that', async () => {
    const { wrapper, setTag, modal } = await mountModal(trip(), [
      { title: 'Dad', tag: 'Hans Meier' },
      { title: 'Dad', tag: 'Karl Berg' },
    ])
    await wrapper.get('input').setValue('dad')
    await wrapper.get('[data-test=tag-add]').trigger('click')
    expect(wrapper.get('input').element.value).toBe('dad')
    modal.getComponent({ name: 'BaseModal' }).vm.$emit('close')
    await flushPromises()
    expect(setTag).not.toHaveBeenCalled()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it("keeps the collection's tag, and ignores Backspace", async () => {
    const { wrapper, setTag } = await mountModal(trip())
    expect(wrapper.find('span.bg-blue-100 button').exists()).toBe(false)
    await wrapper.get('input').trigger('keydown.backspace')
    expect(setTag).not.toHaveBeenCalled()
  })

  it('stays open and says so when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, setTag, modal } = await mountModal(trip())
    setTag.mockRejectedValue(new Error('disk full'))
    await wrapper.get('input').setValue('Ben')
    modal.getComponent({ name: 'BaseModal' }).vm.$emit('close')
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('change every entry')
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.get('input').element.value).toBe('Ben')
  })

  it('leaves out entries that cannot be read', async () => {
    const { modal } = await mountModal([...trip(), { ...makeEntry(4), isEncrypted: true }])
    expect(modal.props('total')).toBe(3)
  })
})
