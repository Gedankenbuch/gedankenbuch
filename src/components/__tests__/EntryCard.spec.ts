import { describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { nextTick } from 'vue'
import i18n from '@/i18n'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import EntryCard from '../EntryCard.vue'
import LockedMark from '../LockedMark.vue'

function mountCard(entry: Partial<Entry>) {
  return shallowMount(EntryCard, {
    props: { entry: { _id: 'entries/1', timestamp: 0, content: 'text', ...entry } as Entry },
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn })] },
  })
}

describe('EntryCard', () => {
  it('shows the first tags and how many more there are', () => {
    const wrapper = mountCard({ tags: ['Anna', 'Rome', 'Food', 'Work', 'Garden'] })
    expect(wrapper.findAll('[data-test=card-tag]').map((t) => t.text())).toEqual(['Anna', 'Rome'])
    expect(wrapper.get('[data-test=card-tags]').text()).toContain('+3')
  })

  it('shows no tags of a hidden or unreadable entry', () => {
    for (const entry of [{ restricted: true }, { isEncrypted: true }, { tags: [] }]) {
      const wrapper = mountCard({ tags: ['Anna'], ...entry })
      expect(wrapper.find('[data-test=card-tags]').exists()).toBe(false)
    }
  })

  it('leaves out the tag of a locked collection until it is unlocked', async () => {
    const wrapper = mountCard({ tags: ['Anna', 'Rome'] })
    const tags = () => wrapper.findAll('[data-test=card-tag]').map((t) => t.text())
    const lock = useLockStore()
    vi.mocked(usePagesStore().isTagHidden).mockImplementation(
      (tag) => tag === 'Anna' && !lock.entriesUnlocked,
    )
    await wrapper.setProps({ entry: { ...wrapper.props('entry') } })
    expect(tags()).toEqual(['Rome'])
    lock.entriesUnlocked = true
    await nextTick()
    expect(tags()).toEqual(['Anna', 'Rome'])
  })

  it('marks a locked entry while it can be read', async () => {
    const wrapper = mountCard({ restricted: true, tags: ['Anna'] })
    useLockStore().entriesUnlocked = true
    await nextTick()
    expect(wrapper.findComponent(LockedMark).exists()).toBe(true)
    expect(wrapper.get('[data-test=card-tags]').classes()).toContain('pr-6')
    expect(mountCard({}).findComponent(LockedMark).exists()).toBe(false)
  })

  it('leaves out the time where only the day is known, but tells what is not synced', async () => {
    expect(mountCard({}).find('[data-test=card-time]').exists()).toBe(true)
    const wrapper = mountCard({ timeUnknown: true })
    expect(wrapper.find('[data-test=card-time]').exists()).toBe(false)
    useEntriesStore().unsyncedEntryIds = ['entries/1']
    await nextTick()
    expect(wrapper.find('[data-test=card-time]').exists()).toBe(true)
  })
})
