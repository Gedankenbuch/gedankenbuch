import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import PageEntryList from '../PageEntryList.vue'

const entry = (fields: Partial<Entry>) =>
  ({ _id: 'entries/1', timestamp: 0, title: '', content: '<p>Rain all day</p>', ...fields }) as Entry

function mountList(entries: Entry[], removing = false) {
  return mount(PageEntryList, {
    props: { entries, tag: 'Norway', removing },
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn })], stubs: { EntryThumbnail: true } },
  })
}

describe('PageEntryList', () => {
  it('shows the text alone when an entry has no title', () => {
    const text = mountList([entry({})]).text()
    expect(text).toContain('Rain all day')
    expect(text).not.toContain('Untitled')
  })

  it('keeps the text and picture of a hidden entry back until unlocked', async () => {
    const list = mountList([entry({ restricted: true })])
    expect(list.text()).not.toContain('Rain')
    expect(list.text()).toContain('Locked')
    expect(list.find('entry-thumbnail-stub').exists()).toBe(false)

    useLockStore().entriesUnlocked = true
    await list.vm.$nextTick()
    expect(list.text()).toContain('Rain all day')
    expect(list.find('entry-thumbnail-stub').exists()).toBe(true)
  })

  it('names the other tags of an entry, but not those of a hidden one', async () => {
    const list = mountList([
      entry({ tags: ['Norway', 'Anna'] }),
      entry({ _id: 'entries/2', tags: ['Norway'] }),
      entry({ _id: 'entries/3', tags: ['Secret'], restricted: true }),
    ])
    expect(list.findAll('[data-test=page-entry-tags]').map((t) => t.text())).toEqual(['#Anna'])
    await list.setProps({ tag: undefined })
    expect(list.text()).toContain('#Norway')
    expect(list.text()).not.toContain('Secret')
  })

  it('offers to remove entries only when asked to', async () => {
    const list = mountList([entry({})])
    expect(list.find('[data-test=page-remove-entry]').exists()).toBe(false)
    await list.setProps({ removing: true })
    await list.get('[data-test=page-remove-entry]').trigger('click')
    expect(list.emitted('remove')).toHaveLength(1)
    expect(list.emitted('open')).toBeUndefined()
  })
})
