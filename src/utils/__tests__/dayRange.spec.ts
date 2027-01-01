import { describe, it, expect } from 'vitest'
import { daysBetween, noonOf } from '../dayRange'

describe('dayRange', () => {
  it('lists every day, over the end of a month and a clock change', () => {
    expect(daysBetween('2022-08-30', '2022-09-02')).toEqual([
      '2022-08-30',
      '2022-08-31',
      '2022-09-01',
      '2022-09-02',
    ])
    expect(daysBetween('2025-03-29', '2025-04-01')).toHaveLength(4)
  })

  it('lists nothing for unfinished, reversed or very long periods', () => {
    expect(daysBetween('', '2025-01-01')).toEqual([])
    expect(daysBetween('2025-01-02', '2025-01-01')).toEqual([])
    expect(daysBetween('1990-01-01', '2025-01-01')).toEqual([])
  })

  it('takes noon in local time', () => {
    expect(noonOf('2025-06-05')).toEqual(new Date(2025, 5, 5, 12))
  })
})
