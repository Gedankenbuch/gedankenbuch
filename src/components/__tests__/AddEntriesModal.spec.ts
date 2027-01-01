import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import db from '@/services/db'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import AddEntriesModal from '../AddEntriesModal.vue'

vi.mock('@/services/db', () => ({
  default: { getEntriesBetweenTimestamps: vi.fn(), onSyncChange: vi.fn() },
}))

const at = (day: number) => new Date(2025, 5, day, 12).getTime()
const entry = (day: number, tags: string[]) =>
  ({ _id: `entries/${day}`, timestamp: at(day), title: `Day ${day}`, content: '', tags }) as Entry

async function mountModal() {
  const wrapper = mount(AddEntriesModal, {
    props: { tag: 'Norway', span: [at(3), at(9)] },
    global: {
      plugins: [i18n, createTestingPinia({ createSpy: vi.fn })],
      stubs: { BaseModal: { template: '<div><slot /><slot name="footer" /></div>' } },
    },
  })
  await flushPromises()
  return wrapper
}

describe('AddEntriesModal', () => {
  beforeEach(() => {
    vi.mocked(db.getEntriesBetweenTimestamps).mockResolvedValue([
      entry(3, ['Norway']),
      entry(5, []),
      entry(8, []),
    ])
  })

  it('marks the days with entries and lists those of the chosen day', async () => {
    const wrapper = await mountModal()
    const label = (day: string) => wrapper.get(`[data-test="day-2025-06-0${day}"]`).attributes('aria-label')
    expect(label('3')).toContain('In this collection')
    expect(label('5')).toContain('Other entries')
    expect(label('4')).not.toContain(', In')
    expect(wrapper.findAll('[data-test=add-candidate]')).toHaveLength(2)

    await wrapper.get('[data-test="day-2025-06-05"]').trigger('click')
    expect(wrapper.findAll('[data-test=add-candidate]')).toHaveLength(1)
    // Once more shows the whole period again
    await wrapper.get('[data-test="day-2025-06-05"]').trigger('click')
    expect(wrapper.findAll('[data-test=add-candidate]')).toHaveLength(2)
  })

  it('offers a new entry on the chosen day, and still adds what is ticked', async () => {
    const wrapper = await mountModal()
    expect(wrapper.find('[data-test=add-new]').exists()).toBe(false)
    await wrapper.get('[data-test=add-candidate] input').trigger('change')
    await wrapper.get('[data-test="day-2025-06-04"]').trigger('click')
    await wrapper.get('[data-test=add-new]').trigger('click')
    await flushPromises()
    expect(useEntriesStore().setTagOnEntries).toHaveBeenCalledWith(['entries/5'], 'Norway', true)
    expect(wrapper.emitted('write')).toEqual([['2025-06-04']])
  })
})
