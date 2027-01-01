import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import BaseModal from '../BaseModal.vue'

const original = Object.getOwnPropertyDescriptor(window, 'visualViewport')
const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 })

describe('BaseModal with the on-screen keyboard', () => {
  beforeEach(() => {
    Object.assign(viewport, { height: 800, offsetTop: 0 })
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
  })

  afterEach(() => {
    if (original) Object.defineProperty(window, 'visualViewport', original)
    else delete (window as { visualViewport?: unknown }).visualViewport
  })

  it('moves into the part of the screen the keyboard leaves, and back', async () => {
    const wrapper = mount(BaseModal, { global: { stubs: { teleport: true } } })
    const backdrop = wrapper.find('.fixed')
    const resize = async (height: number, offsetTop: number) => {
      Object.assign(viewport, { height, offsetTop })
      viewport.dispatchEvent(new Event('resize'))
      await nextTick()
    }
    expect(backdrop.attributes('style')).toBeFalsy()

    await resize(440, 60)
    expect(backdrop.attributes('style')).toContain('top: 60px')
    expect(backdrop.attributes('style')).toContain('bottom: 300px')

    await resize(800, 0)
    expect(backdrop.attributes('style')).toBeFalsy()
    wrapper.unmount()
  })
})
