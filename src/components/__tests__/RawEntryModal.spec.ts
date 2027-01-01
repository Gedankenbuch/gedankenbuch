import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Entry } from '@/types'
import { useEntriesStore, type RawEntry } from '@/stores/entries'
import RawEntryModal from '../RawEntryModal.vue'

describe('RawEntryModal', () => {
  const stored = { _id: 'entries/1', title: '', encryptedData: 'v2:abc', isEncrypted: true } as Entry
  const readable = { _id: 'entries/1', title: 'Secret' } as Entry

  beforeEach(() => setActivePinia(createPinia()))

  async function open(raw: RawEntry) {
    const read = vi.spyOn(useEntriesStore(), 'getRawEntry').mockResolvedValue(raw)
    const wrapper = mount(RawEntryModal, {
      props: { entryId: 'entries/1', rev: '1-a' },
      global: { stubs: { teleport: true } },
    })
    await flushPromises()
    const shown = () => JSON.parse(wrapper.get('[data-test="raw-json"]').text())
    return { wrapper, shown, read }
  }

  it('shows the only form of an entry that is not encrypted', async () => {
    const { wrapper, shown } = await open({ stored: readable, readable })
    expect(shown()).toEqual(readable)
    expect(wrapper.find('[data-test="raw-stored"]').exists()).toBe(false)
  })

  it('switches between the decrypted and the stored form', async () => {
    const { wrapper, shown } = await open({ stored, readable })
    expect(shown()).toEqual(readable)
    await wrapper.get('[data-test="raw-stored"]').trigger('click')
    expect(shown()).toEqual(stored)
  })

  it('shows the stored form if the entry cannot be decrypted', async () => {
    const { wrapper, shown } = await open({ stored, readable: null })
    expect(shown()).toEqual(stored)
    expect(wrapper.find('[data-test="raw-readable"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="raw-hint"]').text()).toContain('can’t decrypt the entry')
  })

  it('reads the data again when the entry changes', async () => {
    const { wrapper, shown, read } = await open({ stored: readable, readable })
    const next = { ...readable, title: 'Changed' }
    read.mockResolvedValue({ stored: next, readable: next })
    await wrapper.setProps({ rev: '2-b' })
    await flushPromises()
    expect(shown().title).toBe('Changed')
  })

  it('copies what is shown', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const { wrapper } = await open({ stored, readable })
    await wrapper.get('[data-test="raw-copy"]').trigger('click')
    await flushPromises()
    expect(JSON.parse(writeText.mock.calls[0][0])).toEqual(readable)
    vi.unstubAllGlobals()
  })
})
