import { describe, expect, it } from 'vitest'
import { decadesBetween, parsePeriod, summarizeYears } from '../lifeTimeline'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()

describe('summarizeYears', () => {
  it('counts entries and keeps the newest one of each day', () => {
    const years = summarizeYears([
      { id: 'c', timestamp: at(2024, 7, 4, 20) },
      { id: 'b', timestamp: at(2024, 7, 4, 8) },
      { id: 'a', timestamp: at(1995, 12, 31, 23) },
    ])
    expect(years.get(2024)?.count).toBe(2)
    expect(years.get(2024)?.months.get(7)?.days.get(4)).toBe('c')
    expect(years.get(1995)?.months.get(12)?.count).toBe(1)
    expect(years.size).toBe(2)
  })
})

describe('decadesBetween', () => {
  it('lists every decade, also those without entries', () => {
    expect(decadesBetween(2026, 1999)).toEqual([2020, 2010, 2000, 1990])
    expect(decadesBetween(2026, 2020)).toEqual([2020])
  })
})

describe('parsePeriod', () => {
  const now = new Date(2026, 5, 15)
  it('reads a year and a month', () => {
    expect(parsePeriod({ year: '2024', month: '7' }, now)).toEqual({ year: 2024, month: 7 })
    expect(parsePeriod({ year: '2024' }, now)).toEqual({ year: 2024 })
  })
  it('ignores nonsense, the future and years too long ago', () => {
    expect(parsePeriod({}, now)).toEqual({})
    expect(parsePeriod({ year: 'x', month: '3' }, now)).toEqual({})
    expect(parsePeriod({ year: '2027' }, now)).toEqual({})
    expect(parsePeriod({ year: '1799' }, now)).toEqual({})
    expect(parsePeriod({ year: '2024', month: '13' }, now)).toEqual({ year: 2024 })
    expect(parsePeriod({ year: '2026', month: '7' }, now)).toEqual({ year: 2026 })
  })
})
