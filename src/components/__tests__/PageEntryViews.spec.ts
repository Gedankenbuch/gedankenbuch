import { describe, it, expect, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import type { Entry } from '@/types'
import type { PageEntryView } from '@/utils/pageEntryView'
import DayContainer from '../DayContainer.vue'
import EntryCard from '../EntryCard.vue'
import EntrySidePanel from '../EntrySidePanel.vue'
import PageEntryViews from '../PageEntryViews.vue'

// One entry per day, oldest first
const entries = Array.from(
  { length: 30 },
  (_, i) => ({ _id: `entries/${i}`, timestamp: new Date(2025, 5, 1 + i, 12).getTime() }) as Entry,
)

function mountViews(view: PageEntryView) {
  return shallowMount(PageEntryViews, {
    props: { entries, tag: 'Norway', view, removing: false },
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn })] },
  })
}

describe('PageEntryViews', () => {
  it('shows the entries in full, in the order given, and more on demand', async () => {
    const wrapper = mountViews('full')
    const days = () => wrapper.findAllComponents(DayContainer).map((d) => d.props('date'))
    expect(days()).toHaveLength(20)
    expect(days()[0]).toBe('2025-06-01')
    await wrapper.get('[data-test=page-show-more]').trigger('click')
    expect(days()).toHaveLength(30)
    expect(wrapper.find('[data-test=page-show-more]').exists()).toBe(false)
  })

  it('opens a card beside the page, until its entry leaves the page', async () => {
    const wrapper = mountViews('grid')
    const open = () => wrapper.getComponent(EntrySidePanel).props('entry')?._id
    wrapper.findAllComponents(EntryCard)[2].vm.$emit('click')
    await vi.waitFor(() => expect(open()).toBe('entries/2'))
    await wrapper.setProps({ entries: entries.slice(0, 2) })
    expect(open()).toBeUndefined()
    await wrapper.setProps({ entries })
    expect(open()).toBeUndefined()
  })
})
