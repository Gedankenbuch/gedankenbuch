import { describe, expect, it } from 'vitest'
import { findBestLayout, TEMPLATES } from '../smartCollageLogic'

const landscape = { w: 1600, h: 1200 }
const portrait = { w: 1200, h: 1600 }

describe('findBestLayout', () => {
  it('knows templates that fill the whole collage', () => {
    for (const { id, slots } of TEMPLATES) {
      const area = slots.reduce((sum, slot) => sum + slot.width * slot.height, 0)
      expect(area, id).toBeCloseTo(1)
    }
  })

  it('makes the collage wider for two landscapes than for two portraits', () => {
    const wide = findBestLayout([landscape, landscape])
    const narrow = findBestLayout([portrait, portrait])
    expect(wide.template.id).toBe('2-even')
    expect(wide.shape).toBeGreaterThan(2)
    expect(narrow.shape).toBe(1.5)
  })

  it('gives the main picture the biggest place', () => {
    for (const main of [0, 1, 2, 3]) {
      const images = [landscape, portrait, landscape, portrait].map((image, i) => ({
        ...image,
        main: i === main,
      }))
      const { order, template } = findBestLayout(images)
      expect(order[0]).toBe(main)
      expect(template.id).toContain('hero')
    }
  })

  it('shows at most four pictures', () => {
    expect(findBestLayout(Array(6).fill(portrait)).order).toHaveLength(4)
  })
})
