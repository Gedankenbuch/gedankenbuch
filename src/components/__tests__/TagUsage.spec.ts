import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import TagUsage from '../TagUsage.vue'

const at = (year: number, restricted = false) => ({
  id: `${year}-${Math.random()}`,
  timestamp: new Date(year, 5, 15).getTime(),
  restricted,
})
const push = vi.fn()
const entries = {
  allTags: ['hiking', 'Jonas Weber', 'secret'],
  loadAllTags: vi.fn(),
  $patch: vi.fn(),
  setTagFilter: vi.fn(),
}
const removeTag = vi.fn()
/** More tags, to have a list that is cut off */
let extra: string[] = []
const lock = reactive({ keyring: null, entriesUnlocked: false })
const hidden = {
  _id: 'pages/x',
  kind: 'person',
  title: 'Hidden',
  tag: 'Hidden Person',
  restricted: true,
}
const jonas = { _id: 'pages/jonas', kind: 'person', title: 'Jonas', tag: 'Jonas Weber' }

vi.mock('vue-router', () => ({ useRouter: () => ({ push, currentRoute: { value: { name: 'stats', hash: '' } } }) }))
vi.mock('@/stores/entries', () => ({ useEntriesStore: () => entries }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => lock }))
vi.mock('@/stores/pages', () => ({
  usePagesStore: () => ({
    preload: vi.fn(),
    ensureLoaded: vi.fn(),
    removeTag,
    isTagHidden: (tag: string) => tag === 'Hidden Person' && !lock.entriesUnlocked,
    byTag: new Map<string, object>([
      ['Jonas Weber', jonas],
      ['Hidden Person', hidden],
    ]),
    entriesByTag: async () =>
      new Map([
        ['hiking', [at(2024), at(2025)]],
        ['Jonas Weber', [at(2024), at(2024), at(2024)]],
        ['Hidden Person', [at(2025)]],
        ['secret', [at(2025, true)]],
        ...extra.map((tag): [string, object[]] => [tag, [at(2024)]]),
      ]),
  }),
}))

async function render() {
  const wrapper = mount(TagUsage, { props: { year: 2025 } })
  await flushPromises()
  const uses = () => wrapper.findAll('[data-test="tag-use"]')
  return { wrapper, uses }
}

describe('TagUsage.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    lock.entriesUnlocked = false
    extra = []
    window.scrollTo = vi.fn()
  })

  it('lists the most used tags first, by the name of the person', async () => {
    const { uses } = await render()
    expect(uses().map((u) => u.text())).toEqual([
      expect.stringMatching(/^Jonas\s*\(Collection\)\s*3/),
      expect.stringMatching(/^hiking\s*2/),
    ])
  })

  it('shows which tags are collections', async () => {
    const { uses } = await render()
    expect(uses()[0].get('[data-test="collection-tag"]').text()).toContain('(Collection)')
    expect(uses()[0].find('svg').exists()).toBe(true)
    expect(uses()[1].find('[data-test="collection-tag"]').exists()).toBe(false)
    expect(uses()[1].find('svg').exists()).toBe(false)
  })

  it('counts a single year', async () => {
    const { wrapper, uses } = await render()
    await wrapper.get('[data-test="tags-year"]').trigger('click')
    expect(uses().map((u) => u.text())).toEqual([expect.stringMatching(/^hiking\s*1/)])
  })

  it('counts hidden entries only once they are unlocked', async () => {
    const { wrapper } = await render()
    expect(wrapper.text()).not.toContain('secret')
    lock.entriesUnlocked = true
    await flushPromises()
    expect(wrapper.text()).toContain('secret')
  })

  it('lists the tag of a hidden collection only once it is unlocked', async () => {
    const { wrapper } = await render()
    expect(wrapper.text()).not.toContain('Hidden')
    lock.entriesUnlocked = true
    await flushPromises()
    expect(wrapper.text()).toContain('Hidden')
  })

  it('opens the collection of a tag, or else a menu that leads to its entries', async () => {
    const { uses } = await render()
    await uses()[0].trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'page', params: { id: 'jonas' } })
    await uses()[1].get('[data-test="tag-options"]').trigger('click')
    await uses()[1].get('[data-test="tag-show"]').trigger('click')
    await flushPromises()
    expect(entries.setTagFilter).toHaveBeenCalledWith(['hiking'])
    expect(push).toHaveBeenLastCalledWith({ name: 'timeline' })
  })

  it('removes a tag from all entries, also those of other years', async () => {
    const { wrapper, uses } = await render()
    await wrapper.get('[data-test="tags-year"]').trigger('click')
    expect(uses()[0].getComponent({ name: 'TagMenu' }).props('entries')).toBe(2)
    await uses()[0].getComponent({ name: 'TagMenu' }).vm.$emit('remove')
    expect(removeTag).toHaveBeenCalledWith('hiking', expect.any(Function))
  })

  it('says so when a tag could not be removed everywhere', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    removeTag.mockRejectedValueOnce(new Error('stopped'))
    const { wrapper, uses } = await render()
    uses()[1].getComponent({ name: 'TagMenu' }).vm.$emit('remove')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('lists the tags that only one entry has', async () => {
    extra = Array.from({ length: 12 }, (_, i) => `once ${i}`)
    const { wrapper, uses } = await render()
    expect(uses()).toHaveLength(10)
    await wrapper.get('[data-test="tags-used-once"]').trigger('click')
    expect(uses()).toHaveLength(12)
    expect(wrapper.text()).not.toContain('hiking')
    await wrapper.get('[data-test="tags-used-once"]').trigger('click')
    expect(uses()).toHaveLength(10)
  })
})
