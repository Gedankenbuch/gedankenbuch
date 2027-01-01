import { describe, expect, it } from 'vitest'
import { FINISHED, writingAt } from '../writing'

const REST = { x: 353, y: 892 }

describe('writingAt', () => {
  it('begins with an empty page and ends with the logo', () => {
    expect(writingAt(0)).toMatchObject({ written: 0, dropsAlpha: 0, ripple: null })
    expect(writingAt(FINISHED)).toMatchObject({ tip: REST, inkAlpha: 1, dropsAlpha: 1 })
    expect(Math.abs(writingAt(FINISHED).lean)).toBeLessThan(3)
  })

  it('never lets the feather jump, also not into the next round', () => {
    for (let t = 0; t < 165; t += 0.05) {
      const a = writingAt(t)
      const b = writingAt(t + 0.05)
      expect(Math.hypot(a.tip.x - b.tip.x, a.tip.y - b.tip.y)).toBeLessThan(25)
      expect(Math.abs(a.lean - b.lean)).toBeLessThan(1)
    }
  })

  it('has cleared the page before the circle is taken back', () => {
    expect(writingAt(79.99).inkAlpha).toBe(0)
    expect(writingAt(80.01).written).toBe(0)
  })

  it('sends out ripples only while the feather rests in the ink', () => {
    for (let t = 0; t < 80; t += 0.1) {
      const { ripple, tip } = writingAt(t)
      if (ripple !== null && ripple < 1) expect(tip).toEqual(REST)
    }
  })
})
