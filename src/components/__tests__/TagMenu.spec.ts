import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { overlayStack } from '@/utils/overlayStack'
import TagMenu from '../TagMenu.vue'

let wrapper: VueWrapper
const open = async (props = {}) => {
  wrapper = mount(TagMenu, { props: { tag: 'Rome', ...props }, attachTo: document.body })
  await wrapper.find('[data-test="tag-options"]').trigger('click')
}
const isOpen = () => wrapper.find('[data-test="tag-menu"]').exists()

describe('TagMenu', () => {
  afterEach(() => wrapper.unmount())

  it.each(['show', 'remove', 'rename', 'collect'])('offers to %s and closes', async (action) => {
    await open()
    await wrapper.find(`[data-test="tag-${action}"]`).trigger('click')
    expect(Object.keys(wrapper.emitted())).toContain(action)
    expect(isOpen()).toBe(false)
  })

  it('asks before it removes the tag from all its entries', async () => {
    await open({ entries: 3 })
    await wrapper.find('[data-test="tag-remove"]').trigger('click')
    expect(wrapper.emitted('remove')).toBeUndefined()
    await wrapper.find('[data-test="tag-remove-cancel"]').trigger('click')
    expect(isOpen()).toBe(false)

    // Opens with the actions again
    await wrapper.find('[data-test="tag-options"]').trigger('click')
    await wrapper.find('[data-test="tag-remove"]').trigger('click')
    await wrapper.find('[data-test="tag-remove-confirm"]').trigger('click')
    expect(wrapper.emitted('remove')).toHaveLength(1)
    expect(isOpen()).toBe(false)
  })

  it('closes with Escape and leaves nothing on the overlay stack', async () => {
    await open()
    expect(isOpen()).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(isOpen()).toBe(false)
    expect(overlayStack.size).toBe(0)
  })

  it('closes with a second click on the tag', async () => {
    await open()
    await wrapper.find('[data-test="tag-options"]').trigger('click')
    expect(isOpen()).toBe(false)
  })
})
