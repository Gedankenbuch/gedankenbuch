import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import LifeChaptersModal from '../LifeChaptersModal.vue'
import LifeMonthEntries from '../LifeMonthEntries.vue'
import HiddenCollections from '../HiddenCollections.vue'
import LifeTimeline from '../LifeTimeline.vue'

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
const entries: Partial<Entry>[] = [
  { _id: 'entries/c', timestamp: at(2024, 7, 22), title: 'Home again' },
  {
    _id: 'entries/b',
    timestamp: at(2024, 7, 4),
    title: '',
    content: '<p>Secret text</p>',
    restricted: true,
  },
  { _id: 'entries/a', timestamp: at(2011, 11, 3), title: 'Leaving' },
]
const index = entries.map((e) => ({ id: e._id!, timestamp: e.timestamp! }))

const { getEntryIndex, getEntriesByIds, getMilestones, push, replace } = vi.hoisted(() => ({
  getEntryIndex: vi.fn(),
  getEntriesByIds: vi.fn(),
  getMilestones: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
}))
vi.mock('@/services/db', () => ({ default: { getEntryIndex, getEntriesByIds, getMilestones } }))

const store = reactive({
  isFiltered: false,
  entryIndex: index,
  indexFullyLoaded: true,
  ensureEntryIndexLoaded: vi.fn(),
  addEntry: vi.fn(),
  $onAction: vi.fn(),
})
const openEntry = vi.fn()
vi.mock('@/composables/useOpenEntry', () => ({ useOpenEntry: () => ({ openEntry }) }))
const pagesStore = reactive({
  pages: [] as Page[],
  get byId() {
    return new Map(this.pages.map((p) => [p._id, p]))
  },
  tagsWithin: (p: Page) => (p.tag ? [p.tag] : []),
  entriesOn: (p: Page, tagged: Map<string, unknown[]>) => tagged.get(p.tag ?? '') ?? [],
  loaded: true,
  unreadableCount: 0,
  syncedEntries: 0,
  ensureLoaded: async () => {},
  entriesByTag: vi.fn(async () => new Map([['norway', index.slice(0, 2).reverse()]])),
})
vi.mock('@/stores/pages', () => ({ usePagesStore: () => pagesStore }))
vi.mock('@/stores/entries', () => ({
  useEntriesStore: () => store,
  decryptEntry: async (e: Entry) => e,
}))
vi.mock('@/stores/lock', () => ({
  useLockStore: () => ({ entriesUnlocked: false, keyring: null }),
}))

const route = reactive<{ query: Record<string, string> }>({ query: {} })
vi.mock('vue-router', () => ({
  RouterLink: { template: '<a><slot /></a>' },
  useRoute: () => route,
  useRouter: () => ({ push, replace }),
}))

async function mountAt(
  query: Record<string, string>,
  props: { born?: string; onPage?: boolean } = {},
) {
  route.query = query
  const wrapper = mount(LifeTimeline, {
    props,
    global: {
      stubs: {
        RouterLink: { template: '<a><slot /></a>' },
        NewMilestoneModal: true,
        LifeMonthEntries: true,
        LifeChaptersModal: true,
      },
    },
  })
  await flushPromises()
  return wrapper
}

describe('LifeTimeline.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    store.isFiltered = false
    pagesStore.pages = []
    store.entryIndex = index
    getMilestones.mockResolvedValue([])
    getEntryIndex.mockResolvedValue(index)
    getEntriesByIds.mockImplementation(async (ids: string[]) =>
      entries.filter((e) => ids.includes(e._id!)),
    )
    store.addEntry.mockResolvedValue({ _id: 'entries/new' })
  })

  it('shows every decade since the first entry and opens a year', async () => {
    const w = await mountAt({})
    expect(w.find('[data-test="life-year-2010"]').exists()).toBe(true)
    expect(w.find('[data-test="life-year-2009"]').exists()).toBe(false)
    await w.get('[data-test="life-year-2024"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ query: { year: 2024 } })
  })

  it('can go back to decades before the diary', async () => {
    const w = await mountAt({})
    await w.get('[data-test="life-earlier"]').trigger('click')
    expect(replace).toHaveBeenCalledWith({
      query: { from: 2000 },
      hash: '#decade-2000',
    })
    route.query = { from: '2000' }
    await flushPromises()
    expect(w.find('[data-test="life-year-2000"]').exists()).toBe(true)
  })

  it('opens the month last looked at when zooming in from the year', async () => {
    const w = await mountAt({ year: '2024', month: '3' })
    route.query = { year: '2024' }
    await flushPromises()
    await w.get('[data-test="life-level-month"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ query: { year: 2024, month: 3 } })
  })

  it('shows the entries of the month below its days', async () => {
    const w = await mountAt({ year: '2024', month: '7' })
    expect(w.getComponent(LifeMonthEntries).props('ids')).toEqual(['entries/c', 'entries/b'])
    expect(
      (await mountAt({ year: '1995', month: '8' })).findComponent(LifeMonthEntries).exists(),
    ).toBe(false)
  })

  it('opens a day with entries in the timeline', async () => {
    const w = await mountAt({ year: '2024', month: '7' })
    await w.get('[data-test="life-day-22"]').trigger('click')
    await flushPromises()
    expect(openEntry).toHaveBeenCalledWith('entries/c')
    expect(store.addEntry).not.toHaveBeenCalled()
  })

  it('asks before writing an entry on an empty day', async () => {
    const w = await mountAt({ year: '1995', month: '8' })
    await w.get('[data-test="life-day-12"]').trigger('click')
    expect(store.addEntry).not.toHaveBeenCalled()
    await w.get('[data-test="life-write"]').trigger('click')
    await flushPromises()
    expect(store.addEntry).toHaveBeenCalledWith(
      expect.objectContaining({ timestamp: at(1995, 8, 12) }),
    )
    expect(openEntry).toHaveBeenCalledWith('entries/new')
  })

  it('covers the whole diary while the timeline is filtered', async () => {
    store.isFiltered = true
    store.entryIndex = [index[0]]
    const w = await mountAt({ year: '2011', month: '11' })
    await w.get('[data-test="life-day-3"]').trigger('click')
    await flushPromises()
    expect(openEntry).toHaveBeenCalledWith('entries/a')
  })

  const page = (p: Partial<Page>): Page => ({
    _id: 'pages/1',
    kind: 'journey',
    title: '',
    content: '',
    ...p,
  })

  it('names milestones in their decade and opens their entry', async () => {
    getMilestones.mockResolvedValue([
      { _id: 'entries/w', timestamp: at(2014, 8, 16), title: 'Wedding' },
      { _id: 'entries/g', timestamp: at(1951, 5, 2), title: '', content: '<p>Married</p>' },
      { _id: 'entries/s', timestamp: at(1950, 1, 9), title: 'Secret', restricted: true },
    ])
    const w = await mountAt({})
    expect(w.getComponent(HiddenCollections).props('entries')).toBe(1)
    const sections = w.findAll('[data-test="life-decade"]')
    expect(sections).toHaveLength(8)
    expect(sections[1].text()).toContain('Wedding')
    expect(sections[7].text()).toContain('Married')
    expect(w.text()).not.toContain('Secret')
    await sections[1].get('[data-test="life-event"]').trigger('click')
    expect(openEntry).toHaveBeenCalledWith('entries/w')
  })

  it('separates the years of a decade', async () => {
    getMilestones.mockResolvedValue([
      { _id: 'entries/1', timestamp: at(2024, 7, 5), title: 'B' },
      { _id: 'entries/2', timestamp: at(2024, 3, 5), title: 'A' },
      { _id: 'entries/3', timestamp: at(2021, 3, 5), title: 'C' },
    ])
    const w = await mountAt({})
    const breaks = w.findAll('[data-test="life-year-break"]').map((b) => b.text())
    expect(breaks).toEqual(['2024', '2021'])
    expect(w.findAll('[data-test="life-event"]')).toHaveLength(3)
  })

  it('puts a period without months above the months', async () => {
    pagesStore.pages = [page({ kind: 'other', title: 'Studies', start: '1996' })]
    const w = await mountAt({ year: '1996' })
    expect(w.get('[data-test="life-sometime"]').text()).toContain('Studies')
    expect(w.findAll('[data-test="life-event"]')).toHaveLength(1)
  })

  it('leaves out locked collections and tells how many', async () => {
    pagesStore.pages = [
      page({ _id: 'pages/a', kind: 'other', title: 'Studies', start: '1996', end: '1999' }),
      page({ _id: 'pages/b', kind: 'other', title: 'Secret', start: '1990', restricted: true }),
      // Has no period, so it wouldn't show here anyway
      page({ _id: 'pages/c', kind: 'other', title: 'Food', restricted: true }),
    ]
    const w = await mountAt({})
    expect(w.text()).toContain('Studies')
    expect(w.text()).not.toContain('Secret')
    expect(w.getComponent(HiddenCollections).props('count')).toBe(1)
  })

  it('draws a journey over the days of its entries', async () => {
    pagesStore.pages = [page({ title: 'Norway by train', tag: 'norway' })]
    const month = await mountAt({ year: '2024', month: '7' })
    expect(month.findAll('[data-test="life-day-bar"]')).toHaveLength(19)
    expect(month.text()).toContain('Norway by train')
    const year = await mountAt({ year: '2024' })
    expect(year.findAll('[data-test="life-month-bar"]')).toHaveLength(1)
  })

  it('offers to write on days before 1970', async () => {
    const w = await mountAt({ year: '1965', month: '3' })
    await w.get('[data-test="life-day-4"]').trigger('click')
    await w.get('[data-test="life-write"]').trigger('click')
    expect(store.addEntry).toHaveBeenCalledWith(
      expect.objectContaining({ timestamp: at(1965, 3, 4) }),
    )
  })

  describe('with a birthday', () => {
    const sections = (w: Awaited<ReturnType<typeof mountAt>>) =>
      w.findAll('[data-test="life-decade"]')

    it('begins at the birth, also when the diary is younger', async () => {
      const w = await mountAt({}, { born: '1985-06-12' })
      expect(sections(w)).toHaveLength(5)
      expect(w.find('[data-test="life-year-1985"]').exists()).toBe(true)
      expect(w.find('[data-test="life-year-1984"]').exists()).toBe(false)
      expect(w.find('[data-test="life-before"]').exists()).toBe(false)
      expect(w.find('[data-test="life-earlier"]').exists()).toBe(false)
    })

    it('puts what was before the birth in a part of its own, by the day', async () => {
      getMilestones.mockResolvedValue([
        { _id: 'entries/m', timestamp: at(1985, 6, 12), title: 'My birth' },
        { _id: 'entries/h', timestamp: at(1985, 3, 1), title: 'House' },
        { _id: 'entries/f', timestamp: at(1958, 5, 2), title: 'Father' },
      ])
      const w = await mountAt({}, { born: '1985-06-12' })
      expect(w.findAll('[data-test="life-before"]')).toHaveLength(1)
      const [birth, eighties] = sections(w).slice(4)
      expect(birth.text()).toContain('My birth')
      expect(birth.text()).not.toContain('House')
      expect(eighties.find('[data-test="life-before"]').exists()).toBe(true)
      expect(eighties.text()).toContain('House')
      expect(eighties.find('[data-test="life-year-1984"]').exists()).toBe(true)
      expect(eighties.find('[data-test="life-year-1985"]').exists()).toBe(false)
      expect(eighties.text()).not.toContain('My birth')
      expect(sections(w).at(-1)!.text()).toContain('Father')
    })

    it('shows ages, but none before the birth', async () => {
      getMilestones.mockResolvedValue([
        { _id: 'entries/w', timestamp: at(2014, 8, 16), title: 'Wedding' },
        { _id: 'entries/f', timestamp: at(1958, 5, 2), title: 'Father' },
      ])
      const w = await mountAt({}, { born: '1985' })
      expect(w.findAll('[data-test="life-age"]')).toHaveLength(1)
    })

    it('needs the year', async () => {
      const w = await mountAt({}, { born: '--06-12' })
      expect(sections(w)).toHaveLength(2)
      expect(w.find('[data-test="life-before"]').exists()).toBe(false)
    })
  })

  describe('chapters', () => {
    beforeEach(() => {
      pagesStore.pages = [
        page({ _id: 'pages/job', kind: 'other', title: 'Job', start: '2008-05', ongoing: true }),
        page({ _id: 'pages/study', kind: 'other', title: 'Studies', start: '2003', end: '2009' }),
      ]
    })

    it('run through every decade they cover and are listed where they begin', async () => {
      const w = await mountAt({})
      const bars = w
        .findAll('[data-test="life-decade"]')
        .map((s) =>
          s
            .findAll('[data-test="life-chapter"]')
            .map((b) => b.attributes('aria-label')!.split(',')[0]),
        )
      expect(bars).toEqual([['Job'], ['Job'], ['Job', 'Studies']])
      expect(w.findAll('[data-test="life-event"]')).toHaveLength(2)
    })

    it('tells the name of a line on a click, and names all in the legend', async () => {
      const w = await mountAt({})
      expect(w.get('[data-test="life-legend"]').text()).toMatch(/Job.*Studies/)
      expect(w.find('[data-test="life-chapter-name"]').exists()).toBe(false)
      await w.get('[data-test="life-chapter"]').trigger('click')
      expect(w.get('[data-test="life-chapter-name"]').text()).toContain('Job')
    })

    it('bend into the row where they begin and carry the milestones of their time', async () => {
      pagesStore.pages[0].tag = 'job'
      pagesStore.pages[1].tag = 'study'
      const milestone = (id: string, y: number, m: number, d: number, tags: string[]) => ({
        _id: `entries/${id}`,
        title: id,
        timestamp: at(y, m, d),
        content: '',
        tags,
      })
      getMilestones.mockResolvedValueOnce([
        milestone('both', 2009, 2, 1, ['job', 'study']),
        milestone('firstDay', 2008, 5, 1, ['job']),
        milestone('contract', 2008, 4, 1, ['job']),
        milestone('other', 2015, 1, 1, ['fun']),
      ])
      const w = await mountAt({})
      expect(w.findAll('[data-test="life-chapter-start"]')).toHaveLength(2)
      const dots = Object.fromEntries(
        w
          .findAll('[data-test="life-event"]')
          .map((e) => [
            e.text().match(/both|firstDay|contract|other|Job|Studies/)![0],
            e.findAll('[data-test="life-chapter-dot"]').length,
          ]),
      )
      const classes = w.findAll('[data-test="life-chapter-dot"]').map((d) => d.classes().join(' '))
      expect(classes).toHaveLength(3)
      // Each in the color of its line
      expect(classes[0]).not.toBe(classes[1])
      expect(dots).toEqual({ other: 0, both: 2, firstDay: 1, Job: 0, contract: 0, Studies: 0 })
      expect(Object.keys(dots)).toEqual(['other', 'both', 'firstDay', 'Job', 'contract', 'Studies'])
    })

    it('stop below what came after them in their last year', async () => {
      pagesStore.pages = [
        page({ _id: 'pages/job', kind: 'other', title: 'Job', start: '2008-05', ongoing: true }),
        page({ _id: 'pages/study', kind: 'other', title: 'Study', start: '2003', end: '2009-02' }),
        page({ _id: 'pages/club', kind: 'other', title: 'Club', start: '1998', end: '2010-02' }),
      ]
      const milestone = (id: string, y: number, m: number) => ({
        _id: `entries/${id}`,
        title: id,
        timestamp: at(y, m, 1),
        content: '',
      })
      getMilestones.mockResolvedValueOnce([
        milestone('d', 2010, 5),
        milestone('c', 2009, 9),
        milestone('b', 2009, 6),
        milestone('a', 2009, 1),
      ])
      const w = await mountAt({})
      const lines = w.findAllComponents({ name: 'LifeChapterLine' })
      const ends = lines.filter((l) => l.find('[data-test="life-chapter-end"]').exists())
      expect(
        ends.map((l) => [l.props('chapter').title, (l.element as HTMLElement).style.gridRow]),
      ).toEqual([
        // After the only event of the decade, so below its row
        ['Club', '5 / 6'],
        // Row 4 is the year, then two later milestones
        ['Study', expect.stringMatching(/^7 \/ /)],
      ])
      expect((ends[0].element as HTMLElement).style.alignSelf).toBe('end')
    })

    it('leave the decade and year in sight, below the legend', async () => {
      pagesStore.pages = [
        page({ _id: 'pages/job', kind: 'other', title: 'Job', start: '2008-05', ongoing: true }),
      ]
      const w = await mountAt({})
      const decade = w
        .findAll('[data-test="life-decade"]')
        .find((d) => d.find('[data-test="life-year-break"]').exists())!
      expect(decade.attributes('style')).toContain('2.75rem')
      expect(decade.get('.sticky').find('h2').exists()).toBe(true)
      expect(decade.get('[data-test="life-year-break"]').classes()).toContain('sticky')
    })

    it('have the end of their dates on a second line, unlike a short journey', async () => {
      pagesStore.pages = [
        page({ _id: 'pages/job', kind: 'other', title: 'Job', start: '2008-05', end: '2012-03' }),
        page({ _id: 'pages/study', kind: 'other', title: 'Studies', start: '2003', end: '2007' }),
        page({ _id: 'pages/trip', title: 'Trip', start: '2009-12-28', end: '2010-01-05' }),
      ]
      const w = await mountAt({})
      const dates = w
        .findAll('[data-test="life-event"] .whitespace-pre')
        .map((d) => d.element.textContent!.replace(/[^\S\n]/g, ' '))
      expect(dates).toEqual(['Dec 2009 – Jan 2010', 'May 2008 –\nMar 2012', '2003 – 2007'])
    })

    it('can be hidden one by one or all together, and stay in the list', async () => {
      pagesStore.pages[1].chapter = false
      const w = await mountAt({})
      const bars = () =>
        w
          .findAll('[data-test="life-chapter"]')
          .map((b) => b.attributes('aria-label')!.split(',')[0])
      expect(bars()).toEqual(['Job', 'Job', 'Job'])
      await w.get('[data-test="life-choose-chapters"]').trigger('click')
      w.getComponent(LifeChaptersModal).vm.$emit('update:shown', false)
      await flushPromises()
      expect(bars()).toEqual([])
      expect(w.findAll('[data-test="life-event"]')).toHaveLength(2)
      localStorage.clear()
    })

    it('are named only where they began while they are hidden', async () => {
      pagesStore.pages[0].chapter = false
      const later = await mountAt({ year: '2015' })
      expect(later.text()).not.toContain('Job')
      expect(later.find('[data-test="life-month-bar"]').exists()).toBe(false)
      expect((await mountAt({ year: '2008' })).text()).toContain('Job')
    })

    it('are named above a year in the middle instead of marking its days', async () => {
      const w = await mountAt({ year: '2015' })
      expect(w.get('[data-test="life-chapters"]').text()).toContain('Job')
      expect(w.get('[data-test="life-chapters"]').text()).not.toContain('Studies')
      expect(w.find('[data-test="life-month-bar"]').exists()).toBe(false)
    })
  })

  it('returns to its part of the page from a year', async () => {
    const w = await mountAt({ year: '2024' }, { onPage: true })
    await w.get('[data-test="life-level-life"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ query: {}, hash: '#life' })
  })
})
