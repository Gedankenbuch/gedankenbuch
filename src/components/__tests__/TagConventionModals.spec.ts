import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import NewPageModal from '../NewPageModal.vue'
import RenameTagModal from '../RenameTagModal.vue'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import type { Page } from '@/types/page'

const dad: Page = { _id: 'pages/dad', kind: 'person', title: 'Dad', content: '', tag: 'Dad' }

const global = () => ({
  plugins: [
    createTestingPinia({
      createSpy: vi.fn,
      stubActions: (name) => name !== 'groupsOf',
      initialState: { pages: { pages: [{ ...dad }] } },
    }),
  ],
  stubs: { teleport: true },
})

describe('a new collection', () => {
  const create = async (
    props: { initialKind: 'journey' | 'person'; initialTag?: string },
    fields: Record<string, string>,
  ) => {
    const wrapper = mount(NewPageModal, {
      props: { tagCounts: new Map([['Mum', 3]]), ...props },
      global: global(),
    })
    for (const [name, value] of Object.entries(fields)) {
      await wrapper.find(`[data-test=${name}]`).setValue(value)
    }
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    return vi.mocked(usePagesStore().create).mock.calls[0]?.[0]
  }

  it('makes the tag of a journey from place and month and saves the period', async () => {
    const fields = {
      'page-name': 'Off the map',
      'page-place': 'Albanien',
      'date-month': '9',
      'date-year': '2022',
    }
    const page = await create({ initialKind: 'journey' }, fields)
    expect(page).toEqual({
      kind: 'journey',
      title: 'Off the map',
      content: '',
      tag: 'Albanien 2022-09',
      start: '2022-09',
    })
    // Without a place, the name has to do
    expect(await create({ initialKind: 'journey' }, { 'page-name': 'Rom' })).toMatchObject({
      tag: 'Rom',
    })
  })

  it('tags a person with the full name, or the name without one', async () => {
    const person = { initialKind: 'person' } as const
    const named = await create(person, { 'page-name': 'Dad', 'page-tag': 'Hans Meier' })
    expect(named).toMatchObject({ title: 'Dad', tag: 'Hans Meier' })
    expect(await create(person, { 'page-name': 'Anna' })).toMatchObject({ tag: 'Anna' })
    // That tag has a page already
    expect(await create(person, { 'page-name': 'dad' })).toBeUndefined()
  })

  it('keeps the tag it is made for', async () => {
    const page = await create({ initialKind: 'person', initialTag: 'Mum' }, { 'page-name': 'Mama' })
    expect(page).toMatchObject({ title: 'Mama', tag: 'Mum' })
    // The page suggests a better tag from the period
    const trip = await create(
      { initialKind: 'journey', initialTag: 'Mum' },
      { 'page-name': 'Visiting Mum', 'date-month': '5', 'date-year': '2024' },
    )
    expect(trip).toMatchObject({ title: 'Visiting Mum', tag: 'Mum', start: '2024-05' })
  })
})

describe('adjusting a tag', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renames the tag and then the page', async () => {
    const wrapper = mount(RenameTagModal, {
      props: {
        pageId: dad._id,
        tag: 'Dad',
        count: 2,
        adjustment: { tag: 'Hans Meier', title: 'Papa' },
      },
      global: global(),
    })
    const store = usePagesStore()
    vi.mocked(store.renameTag).mockResolvedValue(dad._id)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(store.renameTag).toHaveBeenCalledWith('Dad', 'Hans Meier', expect.anything())
    expect(store.update).toHaveBeenCalledWith(dad._id, { title: 'Papa' })
    expect(wrapper.emitted('close')).toEqual([[dad._id]])
  })
})

describe('renaming a tag', () => {
  it('does not take the entries it has renamed for a tag that was there before', async () => {
    const wrapper = mount(RenameTagModal, {
      props: { tag: 'Trip', count: 2 },
      global: global(),
    })
    const entries = useEntriesStore()
    const store = usePagesStore()
    vi.mocked(store.entriesByTag).mockResolvedValue(new Map())
    let fail: (error: Error) => void = () => {}
    vi.mocked(store.renameTag).mockReturnValue(new Promise((_, reject) => (fail = reject)))
    const hint = () => wrapper.find('[data-test=rename-hint]').text()
    const button = () => wrapper.find('[data-test=rename-confirm]').text()

    entries.allTags = ['Trip']
    await wrapper.find('[data-test=rename-tag]').setValue('Journey')
    const before = [hint(), button()]
    await wrapper.find('form').trigger('submit')
    entries.allTags = ['Trip', 'Journey']
    await flushPromises()
    expect([hint(), button()]).toEqual(before)

    // Trying again finishes the same change
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    fail(new Error('offline'))
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    expect([hint(), button()]).toEqual(before)

    // A tag typed afterwards that exists is still one to merge with
    await wrapper.find('[data-test=rename-tag]').setValue('Other')
    entries.allTags = ['Trip', 'Journey', 'Other']
    await flushPromises()
    expect(button()).not.toBe(before[1])
  })
})
