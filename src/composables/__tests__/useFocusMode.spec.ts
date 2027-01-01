import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'

const enter = vi.fn()
const exit = vi.fn()
vi.mock('@vueuse/core', async (original) => ({
  ...(await original<typeof import('@vueuse/core')>()),
  useFullscreen: () => ({ enter, exit }),
}))

import { focusMode, useFocusModeToggle } from '../useFocusMode'

function fullscreenChanged(to: Element | null): void {
  Object.defineProperty(document, 'fullscreenElement', { value: to, configurable: true })
  document.dispatchEvent(new Event('fullscreenchange'))
}

describe('focus mode', () => {
  let scope: EffectScope
  let toggle: () => void

  beforeEach(() => {
    vi.clearAllMocks()
    focusMode.value = false
    scope = effectScope()
    toggle = scope.run(() => useFocusModeToggle())!
  })
  afterEach(() => {
    scope.stop()
    focusMode.value = false
  })

  it('goes full screen and back with the shortcut', () => {
    toggle()
    expect(focusMode.value).toBe(true)
    expect(enter).toHaveBeenCalledOnce()
    toggle()
    expect(focusMode.value).toBe(false)
    expect(exit).toHaveBeenCalledOnce()
  })

  it('ends when the browser leaves full screen, and starts again after that', () => {
    toggle()
    fullscreenChanged(document.documentElement)
    expect(focusMode.value).toBe(true)
    fullscreenChanged(null)
    expect(focusMode.value).toBe(false)

    toggle()
    expect(focusMode.value).toBe(true)
    expect(enter).toHaveBeenCalledTimes(2)
  })
})
