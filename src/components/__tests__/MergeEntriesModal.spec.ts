import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import db from '@/services/db'
import { useDraftsStore, type EntryDraft } from '@/stores/drafts'
import { EntryChangedError, useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import MergeEntriesModal from '../MergeEntriesModal.vue'

const make = (n: number, fields: Partial<Entry> = {}) =>
  ({
    _id: `entries/${n}`,
    _rev: `1-${n}`,
    timestamp: new Date(2025, 5, 1, n).getTime(),
    title: '',
    content: `<p>text ${n}</p>`,
    ...fields,
  }) as Entry

let wrapper: VueWrapper
beforeEach(() => {
  document.body.innerHTML = '<div id="modal-container"></div>'
})
afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
})

async function open(
  entries: Entry[],
  ids = entries.map((e) => e._id),
  drafts: EntryDraft[] = [],
) {
  vi.spyOn(db, 'getEntriesByIds').mockResolvedValue(entries)
  const pinia = createTestingPinia({ createSpy: vi.fn })
  vi.mocked(useDraftsStore().collect).mockReturnValue(drafts)
  wrapper = mount(MergeEntriesModal, {
    props: { ids },
    global: {
      plugins: [i18n, pinia],
      stubs: { teleport: true, EntryThumbnail: true },
    },
  })
  await flushPromises()
  return useEntriesStore()
}
const get = (name: string) => wrapper.find(`[data-test=${name}]`)

describe('MergeEntriesModal', () => {
  it('previews with the suggested main entry, merges with the chosen one and undoes', async () => {
    const entries = [make(1), make(2, { title: 'Headline' })]
    const store = await open(entries)
    expect(get('merge-preview').text()).toMatch(/Headline.*text 2.*text 1/s)

    await wrapper.findAll('[data-test=merge-main] input')[0].setValue(true)
    expect(get('merge-preview').text()).toMatch(/Headline.*text 1.*text 2/s)

    const result = { merged: make(3), originals: entries, remaining: [] }
    vi.mocked(store.mergeEntries).mockResolvedValue(result)
    vi.mocked(store.undoMerge).mockResolvedValue(true)
    await get('merge-confirm').trigger('click')
    await flushPromises()
    expect(store.mergeEntries).toHaveBeenCalledWith(entries, 'entries/1', expect.any(Function))
    expect(get('merge-done').exists()).toBe(true)

    await get('merge-undo').trigger('click')
    await flushPromises()
    expect(store.undoMerge).toHaveBeenCalledWith(result)
    expect(get('merge-undo').exists()).toBe(false)
    await get('merge-close').trigger('click')
    expect(wrapper.emitted('close')).toEqual([[true]])
  })

  it('shows nothing of a restricted entry until it is unlocked', async () => {
    await open([make(1), make(2, { restricted: true, content: '<p>private</p>' })])
    expect(wrapper.text()).not.toContain('private')
    expect(get('merge-confirm').attributes('disabled')).toBeDefined()
    useLockStore().entriesUnlocked = true
    await flushPromises()
    expect(get('merge-preview').text()).toContain('private')
  })

  it('refuses unreadable entries and too many of them', async () => {
    await open([make(1), make(2, { isEncrypted: true })])
    expect(get('merge-error').exists()).toBe(true)
    expect(get('merge-confirm').attributes('disabled')).toBeDefined()
    wrapper.unmount()

    const draft = { entryId: 'entries/2', content: '<p>unsaved</p>', savedAt: 0 }
    await open([make(1), make(2)], undefined, [draft])
    expect(get('merge-confirm').attributes('disabled')).toBeDefined()
    wrapper.unmount()

    vi.mocked(db.getEntriesByIds).mockClear()
    await open([], Array.from({ length: 21 }, (_, n) => `entries/${n}`))
    expect(db.getEntriesByIds).not.toHaveBeenCalled()
    expect(get('merge-confirm').attributes('disabled')).toBeDefined()
  })

  it('shows the entries anew if one was changed meanwhile', async () => {
    const store = await open([make(1), make(2)])
    vi.mocked(store.mergeEntries).mockRejectedValue(new EntryChangedError())
    vi.mocked(db.getEntriesByIds).mockResolvedValue([make(1), make(2, { content: '<p>new</p>' })])
    await get('merge-confirm').trigger('click')
    await flushPromises()
    expect(get('merge-error').exists()).toBe(true)
    expect(get('merge-preview').text()).toContain('new')
  })
})
