import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import PageLifeEvents from '../PageLifeEvents.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

const page = (kind: string, tag: string, more: Partial<Page> = {}): Page => ({
  _id: `pages/${tag}`,
  kind,
  title: tag,
  tag,
  content: '',
  ...more,
})
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const entry = (timestamp: number, tags: string[], more: Partial<Entry> = {}) =>
  ({ _id: `entries/${timestamp}`, timestamp, tags, title: '', content: '', ...more }) as Entry

async function mountEvents(entries: Entry[], id = 'pages/Anna') {
  const wrapper = mount(PageLifeEvents, {
    props: { page: usePagesStore().byId.get(id)!, entries },
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub, PageCover: true } },
  })
  await flushPromises()
  const texts = () =>
    wrapper.findAll('[data-test=life-event]').map((e) => e.findAll('span:not([role=img])').at(-1)!.text())
  return { wrapper, texts }
}

describe('PageLifeEvents', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const store = usePagesStore()
    store.pages = [
      page('person', 'Anna'),
      page('person', 'Ben'),
      page('journey', 'Norway'),
      page('journey', 'Alps', { start: '2019-07' }),
      page('other', 'Garden'),
      page('other', 'Studies', { start: '2010-02', end: '2010-06' }),
    ]
    vi.spyOn(store, 'entriesByTag').mockResolvedValue(
      new Map([
        ['Norway', [{ id: 'a', timestamp: at(2022, 6, 3) }, { id: 'b', timestamp: at(2022, 6, 15) }]],
      ]),
    )
  })

  it('lists milestones, journeys and other periods the person is part of, newest first', async () => {
    const { wrapper, texts } = await mountEvents([
      entry(at(2012, 1, 1), ['Anna', 'Studies', 'Garden', 'Ben']),
      entry(at(2019, 7, 5), ['Anna', 'Alps']),
      entry(at(2020, 5, 1), ['Anna'], { title: 'Wedding', milestone: true }),
      entry(at(2021, 5, 1), ['Anna'], { title: 'Coffee' }),
      entry(at(2022, 6, 5), ['Anna', 'Norway']),
    ])
    expect(texts()).toEqual(['Norway', 'Wedding', 'Alps', 'Studies'])
    expect(wrapper.findAll('[data-test=life-year-break]').map((y) => y.text())).toEqual([
      '2022',
      '2020',
      '2019',
      '2010',
    ])
    // The journey's own dates, not only those of the shared entry
    expect(wrapper.find('[data-test=life-event]').text()).toContain('15')
  })

  it('lists a chapter only if it is linked to the person, in either direction', async () => {
    const store = usePagesStore()
    const years = { start: '2010', end: '2014' }
    store.pages = [
      page('person', 'Anna', { partOf: ['pages/Band'] }),
      page('other', 'Flat', years),
      page('other', 'Marked', { start: '2015-02', end: '2015-06', chapter: true }),
      page('other', 'Unmarked', { start: '2016', end: '2018', chapter: false }),
      page('journey', 'World', { start: '2019', end: '2021' }),
      page('other', 'Band', { start: '2006', end: '2008' }),
      page('other', 'Shared flat', { start: '2002', end: '2004', partOf: ['pages/Anna'] }),
    ]
    const { texts } = await mountEvents([
      entry(at(2012, 1, 1), ['Anna', 'Flat', 'Marked', 'Unmarked', 'World']),
    ])
    expect(texts()).toEqual(['World', 'Unmarked', 'Band', 'Shared flat'])
  })

  it('shows nothing of hidden entries, not even their journeys, until unlocked', async () => {
    const { texts } = await mountEvents([
      entry(at(2020, 5, 1), ['Anna', 'Alps'], {
        content: '<p>Secret</p>',
        milestone: true,
        restricted: true,
      }),
    ])
    expect(texts()).toEqual([])
    useLockStore().entriesUnlocked = true
    await flushPromises()
    expect(texts()).toEqual(['Secret', 'Alps'])
  })

  it('shows the newest ten until asked for all, and nothing without events', async () => {
    const milestones = Array.from({ length: 12 }, (_, i) =>
      entry(at(2000 + i, 1, 1), ['Anna'], { title: `M${i}`, milestone: true }),
    )
    const { wrapper, texts } = await mountEvents(milestones)
    expect(texts()).toHaveLength(10)
    await wrapper.get('[data-test=page-life-all]').trigger('click')
    expect(texts()).toHaveLength(12)
    expect((await mountEvents([entry(at(2020, 1, 1), ['Anna'])])).wrapper.html()).toBe('<!--v-if-->')
  })

  it('lists the collections inside another one, and apart from them those without dates', async () => {
    const store = usePagesStore()
    const inGarden = { partOf: ['pages/Garden'] }
    store.pages = [
      page('other', 'Garden'),
      // Its dates come from the journey inside it
      page('journey', 'North', inGarden),
      page('journey', 'Norway', { partOf: ['pages/North'] }),
      page('journey', 'Alps', { start: '2019-07', ...inGarden }),
      page('other', 'Roses', inGarden),
      page('other', 'Secret', { restricted: true, ...inGarden }),
      page('journey', 'Elsewhere', { start: '2018' }),
    ]
    const { wrapper, texts } = await mountEvents(
      // Sharing an entry is not enough here, unlike for a person
      [entry(at(2020, 5, 1), ['Garden', 'Elsewhere'], { title: 'Digging', milestone: true })],
      'pages/Garden',
    )
    const undated = () => wrapper.findAll('[data-test=page-link]').map((l) => l.text())
    expect(texts()).toEqual(['North', 'Digging', 'Alps'])
    expect(undated()).toEqual(['Roses'])
    useLockStore().entriesUnlocked = true
    await flushPromises()
    expect(undated()).toEqual(['Roses', 'Secret'])
  })
})
