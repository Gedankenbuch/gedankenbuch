import { describe, it, expect } from 'vitest'
import { newEntryDay } from '../newEntryDay'

const at = (day: number, month = 6) => new Date(2025, month - 1, day, 21).getTime()
const now = at(20, 9)
const june = { from: 20250603, to: 20250605 }

describe('newEntryDay', () => {
  it('is the first day of a past period without an entry', () => {
    expect(newEntryDay(june, [], { now })).toBe('2025-06-03')
    expect(newEntryDay(june, [at(3), at(5)], { now })).toBe('2025-06-04')
  })

  it('is the last day if all have one', () => {
    expect(newEntryDay(june, [at(3), at(4), at(5)], { now })).toBe('2025-06-05')
  })

  it('is the start of a period of years', () => {
    expect(newEntryDay({ from: 19940101, to: 19981231 }, [], { now })).toBe('1994-01-01')
  })

  it('is today without a period, or if it is not over', () => {
    expect(newEntryDay(null, [at(3)], { now })).toBe('2025-09-20')
    expect(newEntryDay({ from: 20250901, to: 20250920 }, [], { now })).toBe('2025-09-20')
    expect(newEntryDay({ from: 20251001, to: 20251005 }, [], { now })).toBe('2025-09-20')
  })

  it('is today on a journey with an entry from yesterday', () => {
    const journey = { from: 20250917, to: 20250919 }
    expect(newEntryDay(journey, [], { now, underWay: true })).toBe('2025-09-20')
    expect(newEntryDay(journey, [], { now })).toBe('2025-09-17')
    expect(newEntryDay({ from: 20250917, to: 20250918 }, [], { now, underWay: true })).toBe(
      '2025-09-17',
    )
  })
})
