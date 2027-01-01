import { describe, it, expect, vi, afterEach } from 'vitest'
import { overlayStack } from '../overlayStack'

const root = document.documentElement
const flushTimers = () => new Promise((r) => setTimeout(r, 0))

describe('overlayStack', () => {
  afterEach(async () => {
    for (const id of ['a', 'b', 'panel']) overlayStack.unregister(id)
    await flushTimers()
  })

  it('locks page scrolling while an overlay is open', () => {
    overlayStack.register('a', vi.fn())
    expect(root.style.overflow).toBe('hidden')
    overlayStack.unregister('a')
    expect(root.style.overflow).toBe('')
  })

  it('keeps scrolling for overlays that opt out', () => {
    overlayStack.register('panel', vi.fn(), { lockScroll: false })
    expect(root.style.overflow).toBe('')
  })

  it('stays locked until the last locking overlay closes', () => {
    overlayStack.register('a', vi.fn())
    overlayStack.register('b', vi.fn())
    overlayStack.unregister('b')
    expect(root.style.overflow).toBe('hidden')
    overlayStack.unregister('a')
    expect(root.style.overflow).toBe('')
  })

  it('closes only the top overlay on Escape', () => {
    const closeA = vi.fn()
    const closeB = vi.fn()
    overlayStack.register('a', closeA)
    overlayStack.register('b', closeB)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closeB).toHaveBeenCalledOnce()
    expect(closeA).not.toHaveBeenCalled()
  })

  it('adds a history entry so Back closes the overlay instead of leaving', () => {
    const before = history.length
    const close = vi.fn()
    overlayStack.register('a', close)
    expect(history.length).toBe(before + 1)
    expect(history.state.__overlay).toBe(true)

    // The browser's Back pops our entry
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    expect(close).toHaveBeenCalledOnce()
  })

  it('skips the Back handling for overlays that opt out', () => {
    const before = history.length
    overlayStack.register('panel', vi.fn(), { closeOnBack: false })
    expect(history.length).toBe(before)
  })

  it('goes back over its own entry when an overlay is closed another way', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {})
    overlayStack.register('a', vi.fn())
    overlayStack.unregister('a')
    await flushTimers()
    expect(back).toHaveBeenCalledOnce()
    back.mockRestore()
  })
})
