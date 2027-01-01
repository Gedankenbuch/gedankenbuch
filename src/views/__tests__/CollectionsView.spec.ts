import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import i18n from '@/i18n'
import HiddenCollections from '@/components/HiddenCollections.vue'
import NewPageModal from '@/components/NewPageModal.vue'
import RenameTagModal from '@/components/RenameTagModal.vue'
import { useLockStore } from '@/stores/lock'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import type { Page } from '@/types/page'
import CollectionsView from '../CollectionsView.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn() }),
}))

const page = (kind: string, tag: string, more: Partial<Page> = {}): Page => ({
  _id: `pages/${tag}`,
  kind,
  title: tag,
  tag,
  content: '',
  ...more,
})
const entry = (id: string, month: number, day: number): EntryRef => ({
  id,
  timestamp: new Date(2025, month - 1, day, 12).getTime(),
})

async function mountView(
  pages: Page[],
  entriesByTag = async () =>
    new Map([
      ['Norway', [entry('a', 6, 3), entry('b', 6, 15)]],
      ['Anna', [entry('b', 6, 15)]],
    ]),
) {
  const store = usePagesStore()
  store.pages = pages
  store.loaded = true
  vi.spyOn(store, 'ensureLoaded').mockResolvedValue(undefined)
  vi.spyOn(useEntriesStore(), 'loadAllTags').mockResolvedValue(undefined)
  vi.spyOn(store, 'entriesByTag').mockImplementation(entriesByTag)
  const wrapper = mount(CollectionsView, {
    global: {
      plugins: [i18n],
      stubs: {
        RouterLink: RouterLinkStub,
        PageCover: true,
        NewPageModal: true,
        RenameTagModal: true,
      },
    },
  })
  await flushPromises()
  const titles = () => wrapper.findAll('[data-test=page-card] .font-medium').map((t) => t.text())
  return { wrapper, titles }
}

describe('CollectionsView', () => {
  const all = [
    page('journey', 'Norway'),
    page('person', 'Anna'),
    page('other', 'Garden', { start: '2003', end: '2012' }),
    page('place', 'Berlin'),
  ]

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('shows one kind at a time and remembers which', async () => {
    const { wrapper, titles } = await mountView(all)
    expect(titles()).toEqual(['Norway'])
    await wrapper.find('[data-test=kind-tab-person]').trigger('click')
    expect(titles()).toEqual(['Anna'])
    expect(localStorage.getItem('memoir_collections_kind')).toBe('person')
    // Kinds this version doesn't know are not lost
    await wrapper.find('[data-test=kind-tab-other]').trigger('click')
    expect(titles()).toEqual(['Berlin', 'Garden'])
    // A new collection starts with the kind in view
    await wrapper.find('[data-test=new-page]').trigger('click')
    expect(wrapper.findComponent(NewPageModal).props('initialKind')).toBe('other')
  })

  it('leaves out locked collections until they are unlocked', async () => {
    const { wrapper, titles } = await mountView([
      page('person', 'Anna'),
      page('person', 'Anna Secret', { title: 'Anna', restricted: true }),
      page('journey', 'Rome', { restricted: true }),
    ])
    // Starts with a kind that has something to show
    expect(titles()).toEqual(['Anna'])
    expect(wrapper.text()).not.toContain('Secret')
    expect(wrapper.find('[data-test=page-card-tag]').exists()).toBe(false)
    expect(wrapper.get('[data-test=kind-tab-person]').text()).toBe('People 1')
    expect(wrapper.getComponent(HiddenCollections).props('count')).toBe(1)

    // Nothing but the hint, as the tab isn't empty
    await wrapper.get('[data-test=kind-tab-journey]').trigger('click')
    expect(titles()).toEqual([])
    expect(wrapper.find('[data-test=kind-empty]').exists()).toBe(false)

    await wrapper.get('[data-test=unlock-collections]').trigger('click')
    expect(useLockStore().entriesUnlocked).toBe(true)
    expect(titles()).toEqual(['Rome'])
    expect(wrapper.find('[data-test=hidden-collections]').exists()).toBe(false)
  })

  it('counts and dates a journey by the collections inside it too', async () => {
    const { wrapper } = await mountView([
      page('journey', 'North'),
      page('journey', 'Norway', { partOf: ['pages/North'] }),
      page('person', 'Anna', { partOf: ['pages/North'] }),
    ])
    const north = wrapper.findAll('[data-test=page-card]').find((c) => c.text().includes('North'))!
    // The entry that both have counts once
    expect(north.get('[data-test=page-count]').text()).toContain('2')
    expect(north.get('[data-test=page-summary]').text()).toContain('15')
  })

  it('shows the tag only of people who share a name', async () => {
    const { wrapper } = await mountView([
      page('journey', 'Rom 2019-05', { title: 'Rom' }),
      page('journey', 'Rom 2024-05', { title: 'Rom' }),
      page('person', 'Anna Berg', { title: 'Anna' }),
      page('person', 'Anna Klein', { title: 'anna' }),
      page('person', 'Rom', { title: 'Rom' }),
    ])
    expect(wrapper.find('[data-test=page-card-tag]').exists()).toBe(false)
    await wrapper.find('[data-test=kind-tab-person]').trigger('click')
    const tags = wrapper.findAll('[data-test=page-card-tag]').map((t) => t.text())
    expect(tags.sort()).toEqual(['#Anna Berg', '#Anna Klein'])
  })

  it('marks chapters: long periods and those chosen as one', async () => {
    const { wrapper } = await mountView([
      page('other', 'Job', { start: '2003', end: '2012' }),
      page('other', 'Unwanted', { start: '2003', end: '2012', chapter: false }),
      page('other', 'Course', { start: '2020-03', end: '2020-05', chapter: true }),
      page('other', 'Food'),
    ])
    const marked = wrapper
      .findAll('[data-test=page-card]')
      .filter((card) => card.find('[data-test=page-chapter]').exists())
    expect(marked.map((card) => card.find('.font-medium').text())).toEqual(['Course', 'Job'])
  })

  it('puts the own page first and tells it apart', async () => {
    const { wrapper, titles } = await mountView([
      page('person', 'Anna', { start: '2010', ongoing: true }),
      page('person', 'Stefan', { self: true, start: '1985' }),
    ])
    expect(titles()).toEqual(['Stefan', 'Anna'])
    const [me, anna] = wrapper.findAll('[data-test=page-card]')
    expect(me.find('[data-test=page-me]').exists()).toBe(true)
    expect(me.find('[data-test=page-chapter]').exists()).toBe(false)
    expect(anna.find('[data-test=page-me]').exists()).toBe(false)
    expect(anna.find('[data-test=page-chapter]').exists()).toBe(true)
  })

  it('shows no collections before their order is known', async () => {
    let found: (entries: Map<string, EntryRef[]>) => void = () => {}
    const { wrapper, titles } = await mountView(
      [page('journey', 'Alps'), page('journey', 'Norway')],
      () => new Promise((resolve) => (found = resolve)),
    )
    expect(titles()).toEqual([])
    expect(wrapper.find('[role=status]').exists()).toBe(true)
    found(
      new Map([
        ['Norway', [entry('b', 6, 15)]],
        ['Alps', [entry('a', 6, 3)]],
      ]),
    )
    await flushPromises()
    expect(titles()).toEqual(['Norway', 'Alps'])
    expect(wrapper.find('[role=status]').exists()).toBe(false)
  })

  it('sorts people by their newest entry, those without any last', async () => {
    const { titles } = await mountView(
      ['Anna', 'Ben', 'Clara', 'Dora', 'Me'].map((name) =>
        page('person', name, { self: name === 'Me' || undefined }),
      ),
      async () =>
        new Map([
          ['Me', [entry('a', 1, 1)]],
          ['Anna', [entry('b', 2, 1)]],
          ['Clara', [entry('a', 1, 1), entry('c', 6, 15)]],
          ['Dora', [{ id: 'old', timestamp: Date.UTC(1951, 4, 2) }]],
        ]),
    )
    expect(titles()).toEqual(['Me', 'Clara', 'Anna', 'Dora', 'Ben'])
  })

  it('puts collections under their groups, and those without one last', async () => {
    const { wrapper } = await mountView([
      page('person', 'Me', { self: true, group: 'Family' }),
      page('person', 'Zoe'),
      page('person', 'Ben', { group: 'Work' }),
      page('person', 'Clara', { group: 'family' }),
      page('person', 'Anna', { group: 'Family' }),
      page('person', 'Secret', { group: 'Therapy', restricted: true }),
      page('journey', 'Norway', { group: 'North' }),
    ])
    const groups = () =>
      wrapper
        .findAll('[data-test=page-group]')
        .map((g) => [
          g.find('h2').exists() ? g.find('h2').text() : null,
          ...g.findAll('[data-test=page-card] .font-medium').map((title) => title.text()),
        ])
    // Journeys have none
    expect(groups()).toEqual([[null, 'Norway']])
    await wrapper.find('[data-test=kind-tab-person]').trigger('click')
    // A group with nothing but locked collections stays hidden
    expect(groups()).toEqual([
      [null, 'Me'],
      ['Family', 'Anna', 'Clara'],
      ['Work', 'Ben'],
      ['Without a group', 'Zoe'],
    ])
    expect(wrapper.text()).not.toContain('Therapy')
    useLockStore().entriesUnlocked = true
    await nextTick()
    expect(groups().map(([name]) => name)).toEqual([
      null,
      'Family',
      'Therapy',
      'Work',
      'Without a group',
    ])
  })

  it('shows no headings without groups', async () => {
    const { wrapper } = await mountView([page('other', 'Garden'), page('other', 'Diving')])
    expect(wrapper.findAll('[data-test=page-group]')).toHaveLength(1)
    expect(wrapper.find('[data-test=page-group] h2').exists()).toBe(false)
  })

  it('starts with a kind that has collections', async () => {
    const { wrapper, titles } = await mountView([page('person', 'Anna')])
    expect(titles()).toEqual(['Anna'])
    await wrapper.find('[data-test=kind-tab-journey]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test=kind-empty]').exists()).toBe(true)
  })

  it('shows the period, the number of entries and the people of a journey', async () => {
    const { wrapper } = await mountView(all)
    const card = wrapper.find('[data-test=page-card]')
    expect(card.find('[data-test=page-summary]').text()).toMatch(/^Jun 3\s–\s15, 2025$/)
    expect(card.find('[data-test=page-count]').text()).toContain('2')
    expect(card.findAll('[data-test=person-name]').map((p) => p.text())).toEqual(['Anna'])
  })

  it('renames a tag without a page only after choosing to', async () => {
    const { wrapper } = await mountView([page('journey', 'Norway')])
    await wrapper.find('[data-test=rename-tags]').trigger('click')
    await wrapper.find('[data-test=free-tag]').trigger('click')
    expect(wrapper.findComponent(NewPageModal).exists()).toBe(false)
    const dialog = wrapper.findComponent(RenameTagModal)
    expect(dialog.props()).toMatchObject({ tag: 'Anna', count: 1, pageId: undefined })
    dialog.vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent(RenameTagModal).exists()).toBe(false)
  })
})
