import { describe, it, expect, afterEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useKeyboardInset } from '../useKeyboardInset'

class FakeVisualViewport extends EventTarget {
  height = 800
  offsetTop = 0
}

const original = Object.getOwnPropertyDescriptor(window, 'visualViewport')

const setup = () => {
  const vv = new FakeVisualViewport()
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
  let inset!: ReturnType<typeof useKeyboardInset>
  const wrapper = mount(
    defineComponent({
      setup() {
        inset = useKeyboardInset()
        return () => h('div')
      },
    }),
  )
  return { vv, wrapper, inset: () => inset.value }
}

afterEach(() => {
  if (original) Object.defineProperty(window, 'visualViewport', original)
  else delete (window as { visualViewport?: unknown }).visualViewport
})

describe('useKeyboardInset', () => {
  it('is 0 without a keyboard', () => {
    expect(setup().inset()).toBe(0)
  })

  it('reports the height the keyboard covers', async () => {
    const { vv, inset } = setup()
    vv.height = 460
    vv.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(inset()).toBe(340)
  })

  it('accounts for the visual viewport being scrolled (iOS)', async () => {
    const { vv, inset } = setup()
    vv.height = 460
    vv.offsetTop = 100
    vv.dispatchEvent(new Event('scroll'))
    expect(inset()).toBe(240)
  })

  it('ignores small changes from browser chrome', () => {
    const { vv, inset } = setup()
    vv.height = 744
    vv.dispatchEvent(new Event('resize'))
    expect(inset()).toBe(0)
  })

  it('stops listening once unmounted', () => {
    const { vv, wrapper, inset } = setup()
    wrapper.unmount()
    vv.height = 400
    vv.dispatchEvent(new Event('resize'))
    expect(inset()).toBe(0)
  })
})
