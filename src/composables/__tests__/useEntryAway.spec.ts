import { afterEach, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useEntryAway } from '../useEntryAway'

afterEach(() => vi.unstubAllGlobals())

it('tells where the entry is once it is out of sight', async () => {
  let report = (_isIntersecting: boolean, _top: number) => {}
  const disconnect = vi.fn()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: unknown[]) => void) {
        report = (isIntersecting, top) => callback([{ isIntersecting, boundingClientRect: { top } }])
      }
      observe() {}
      disconnect = disconnect
    },
  )
  const wrapper = mount(
    defineComponent({
      setup() {
        const away = useEntryAway(() => document.body)
        return () => h('p', String(away.value))
      },
    }),
  )
  for (const [visible, top, expected] of [
    [true, 100, 'null'],
    [false, -900, 'above'],
    [false, 900, 'below'],
    [true, 0, 'null'],
  ] as const) {
    report(visible, top)
    await nextTick()
    expect(wrapper.text()).toBe(expected)
  }
  wrapper.unmount()
  expect(disconnect).toHaveBeenCalled()
})
