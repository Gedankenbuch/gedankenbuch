import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import AttachmentTitle from '../AttachmentTitle.vue'

function mountTitle(title?: string, editable = true) {
  const entry = {
    _id: 'entries/1',
    ...(title && { attachmentTitles: { 'a.mp3': title } }),
  } as unknown as Entry
  const wrapper = mount(AttachmentTitle, {
    props: { entry, name: 'a.mp3', placeholder: 'Add title', fallback: 'a.mp3', editable },
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn })] },
    attachTo: document.body,
  })
  const edit = async (text: string) => {
    await wrapper.get('[data-test=attachment-title]').trigger('click')
    await wrapper.get('input').setValue(text)
  }
  return { wrapper, edit, save: vi.mocked(useEntriesStore().setAttachmentTitle) }
}

describe('AttachmentTitle', () => {
  it('shows the file name until there is a title', () => {
    expect(mountTitle().wrapper.text()).toBe('a.mp3')
    expect(mountTitle('Interview').wrapper.text()).toBe('Interview')
  })

  it('saves once, with Enter or when the field is left', async () => {
    const { wrapper, edit, save } = mountTitle()
    await edit('Interview')
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(save.mock.calls).toEqual([['entries/1', 'a.mp3', 'Interview']])
    expect(wrapper.find('input').exists()).toBe(false)

    await edit('Song')
    await wrapper.get('input').trigger('blur')
    await flushPromises()
    expect(save).toHaveBeenLastCalledWith('entries/1', 'a.mp3', 'Song')
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('drops the change with Esc and saves nothing without one', async () => {
    const { wrapper, edit, save } = mountTitle('Interview')
    await edit('Other')
    await wrapper.get('input').trigger('keydown', { key: 'Escape' })
    await flushPromises()
    await edit('Interview ')
    await wrapper.get('input').trigger('blur')
    await flushPromises()
    expect(save).not.toHaveBeenCalled()
    expect(wrapper.text()).toBe('Interview')
  })

  it('keeps the text when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, edit, save } = mountTitle()
    save.mockRejectedValueOnce(new Error('no'))
    await edit('Interview')
    await wrapper.get('input').trigger('blur')
    await flushPromises()
    expect(wrapper.get('input').element.value).toBe('Interview')
  })

  it('only shows a title where it cannot be changed', () => {
    expect(mountTitle(undefined, false).wrapper.text()).toBe('')
    const { wrapper } = mountTitle('Interview', false)
    expect(wrapper.text()).toBe('Interview')
    expect(wrapper.find('button').exists()).toBe(false)
  })
})
