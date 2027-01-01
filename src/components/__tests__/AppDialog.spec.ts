import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AppDialog from '../AppDialog.vue'
import { useDialogStore } from '@/stores/dialog'

describe('AppDialog', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const open = async (destructive = false) => {
    const wrapper = mount(AppDialog, { attachTo: document.body })
    const dialog = useDialogStore()
    const answer = dialog.open({ type: 'confirm', message: 'Delete it?', destructive })
    await flushPromises()
    return { wrapper, dialog, answer }
  }

  it('puts focus on Cancel, so Enter never confirms by accident', async () => {
    const { wrapper } = await open(true)
    expect(document.activeElement).toBe(wrapper.find('[data-test="dialog-cancel"]').element)
    wrapper.unmount()
  })

  it('shows destructive confirms in red', async () => {
    const { wrapper } = await open(true)
    expect(wrapper.find('[data-test="dialog-confirm"]').classes()).toContain('bg-red-600')
    wrapper.unmount()
  })

  it('cancels on Escape', async () => {
    const { wrapper, answer } = await open()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(await answer).toBe(false)
    wrapper.unmount()
  })

  it('keeps Tab inside the dialog', async () => {
    const { wrapper } = await open()
    const confirm = wrapper.find('[data-test="dialog-confirm"]')
    ;(confirm.element as HTMLElement).focus()
    await wrapper.find('[role="alertdialog"]').trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).toBe(wrapper.find('[data-test="dialog-cancel"]').element)
    wrapper.unmount()
  })
})
