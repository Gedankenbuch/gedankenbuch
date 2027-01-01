import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearRoomBelow, isHoldingEntry, scrollToEntry } from '../scrollToEntry'

describe('scrollToEntry', () => {
  const scrolled = vi.fn()
  let resized: () => void
  const disconnect = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback
        }
        observe() {}
        disconnect = disconnect
      },
    )
    Element.prototype.scrollIntoView = function () {
      scrolled(this.id)
    }
    document.body.innerHTML = `
      <div class="timeline"><div class="timeline-content">
        <div class="day-container" id="day1"><div class="day-entries"><div id="E-new"></div></div></div>
        <div class="day-container" id="day2"><div class="day-entries">
          <div id="E-late"></div><div id="E-old"></div>
        </div></div>
      </div></div>`
    document.getElementById('E-old')!.getBoundingClientRect = () => ({ top: 1500 }) as DOMRect
  })

  afterEach(() => {
    vi.runAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  const timeline = () => document.querySelector<HTMLElement>('.timeline')!

  it('makes room for the last entry to reach the top', () => {
    expect(scrollToEntry('entries/old')).toBe(true)
    expect(timeline().style.minHeight).toBe(`${1500 + window.innerHeight}px`)
    expect(scrolled).toHaveBeenLastCalledWith('E-old')
    clearRoomBelow(timeline())
    expect(timeline().style.minHeight).toBe('')
  })

  it('starts at the heading of the day for its first entry', () => {
    scrollToEntry('entries/late')
    expect(scrolled).toHaveBeenLastCalledWith('day2')
  })

  it('keeps the entry in place until the user does something', () => {
    scrollToEntry('entries/old')
    resized()
    expect(scrolled).toHaveBeenCalledTimes(2)
    expect(isHoldingEntry()).toBe(true)
    window.dispatchEvent(new Event('wheel'))
    expect(isHoldingEntry()).toBe(false)
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it('stops keeping it in place after a while', () => {
    scrollToEntry('entries/old')
    vi.advanceTimersByTime(5000)
    expect(isHoldingEntry()).toBe(false)
  })

  it('does nothing for an entry that is not loaded', () => {
    expect(scrollToEntry('entries/none')).toBe(false)
    expect(scrolled).not.toHaveBeenCalled()
  })
})
