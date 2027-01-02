import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import { useDialogStore } from '@/stores/dialog'
import InlineDelete from '../InlineDelete.vue'

function mountDelete(action = vi.fn().mockResolvedValue(undefined)) {
  const wrapper = mount(InlineDelete, {
    props: { label: 'Delete picture', action },
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn })] },
    attachTo: document.body,
  })
  const button = (name = '') => wrapper.find(`[data-test="inline-delete${name}"]`)
  return { wrapper, action, button }
}

describe('InlineDelete', () => {
  it('deletes only after a second press', async () => {
    const { wrapper, action, button } = mountDelete()
    await button().trigger('click')
    expect(action).not.toHaveBeenCalled()
    expect(button().exists()).toBe(false)
    await button('-confirm').trigger('click')
    await flushPromises()
    expect(action).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('goes back to the icon with Cancel, Esc and a press elsewhere', async () => {
    const { wrapper, action, button } = mountDelete()
    const leave = [
      () => button('-cancel').trigger('click'),
      () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
      async () => {
        // vueuse ignores clicks until a timer after the last one has run
        await new Promise((resolve) => setTimeout(resolve, 0))
        // vueuse ignores the click if the press began inside
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      },
    ]
    for (const how of leave) {
      await button().trigger('click')
      await flushPromises()
      expect(document.activeElement).toBe(button('-cancel').element)
      await how()
      await flushPromises()
      expect(button().exists()).toBe(true)
    }
    expect(action).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('says so when deleting fails, and can be tried again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, button } = mountDelete(vi.fn().mockRejectedValue(new Error('no')))
    await button().trigger('click')
    await button('-confirm').trigger('click')
    await flushPromises()
    expect(useDialogStore().alert).toHaveBeenCalled()
    expect(button().exists()).toBe(true)
    wrapper.unmount()
  })
})
