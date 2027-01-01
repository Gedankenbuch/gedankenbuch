import { describe, expect, it } from 'vitest'
import { isRecent, livedDay, writingAbout } from '../writingTime'

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()

describe('writingAbout', () => {
  it.each([
    [5, 0, 'yesterday'],
    [11, 59, 'yesterday'],
    [12, 0, 'now'],
    [17, 59, 'now'],
    [18, 0, 'today'],
    [23, 59, 'today'],
    [2, 59, 'today'],
    [4, 59, 'today'],
  ])('%i:%i is about %s', (hour, minute, about) => {
    expect(writingAbout(at(20, hour, minute), [at(18, 13)])).toBe(about)
  })

  it('does not ask about yesterday if that evening has an entry', () => {
    expect(writingAbout(at(20, 8), [at(19, 22)])).toBe('now')
    expect(writingAbout(at(20, 8), [at(20, 1)])).toBe('now')
    // These leave the evening untold
    expect(writingAbout(at(20, 8), [at(19, 9)])).toBe('yesterday')
    expect(writingAbout(at(20, 8), [at(19, 2)])).toBe('yesterday')
  })

  it('welcomes back after more than two weeks, at any time of day', () => {
    expect(writingAbout(at(20, 8), [at(5, 8)])).toBe('back')
    expect(writingAbout(at(20, 20), [at(5, 8), at(2, 8)])).toBe('back')
    expect(writingAbout(at(20, 20), [at(6, 21)])).toBe('today')
  })

  it('ignores entries with a date in the future', () => {
    expect(writingAbout(at(20, 20), [at(28, 8)])).toBe('today')
    expect(writingAbout(at(20, 20), [at(28, 8), at(1, 8)])).toBe('back')
  })
})

describe('livedDay', () => {
  it('ends in the early morning', () => {
    expect(livedDay(at(20, 4, 59))).toBe('2026-12-19')
    expect(livedDay(at(20, 5))).toBe('2026-12-20')
    expect(livedDay(new Date(2027, 0, 1, 1))).toBe('2026-12-31')
  })
})

describe('isRecent', () => {
  it('covers the day, also past midnight', () => {
    expect(isRecent(at(20, 9), at(20, 21))).toBe(true)
    expect(isRecent(at(20, 23, 50), at(21, 0, 10))).toBe(true)
    expect(isRecent(at(19, 20), at(20, 21))).toBe(false)
  })

  it('covers yesterday in the morning only', () => {
    expect(isRecent(at(19, 20), at(20, 9))).toBe(true)
    expect(isRecent(at(19, 20), at(20, 14))).toBe(false)
    expect(isRecent(at(18, 20), at(20, 9))).toBe(false)
    // Still the evening of the 19th
    expect(isRecent(at(18, 20), at(20, 1))).toBe(false)
  })
})
