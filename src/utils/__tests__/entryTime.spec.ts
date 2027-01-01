import { afterEach, describe, expect, it } from 'vitest'
import {
  clockMoment,
  entryDate,
  foreignOffset,
  homeTimeZone,
  movedTo,
  zoneOffset,
  type EntryMoment,
} from '../entryTime'

// Whatever time zone the tests run in, the results are the same: run them with
// TZ=Asia/Tokyo or TZ=America/New_York too
const shown = (moment: EntryMoment) => {
  const d = entryDate(moment)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const picked = (year: number, month: number, day: number, hour: number, minute: number) =>
  new Date(year, month - 1, day, hour, minute).getTime()

afterEach(() => void (homeTimeZone.value = ''))

describe('entryDate', () => {
  const timestamp = Date.parse('2026-05-10T22:30:00Z')

  it('shows the clock of the place an entry was written in', () => {
    homeTimeZone.value = 'Europe/Berlin'
    expect(shown({ timestamp, utcOffset: 60 })).toBe('2026-05-10 23:30')
    expect(shown({ timestamp, utcOffset: -330 })).toBe('2026-05-10 17:00')
  })

  it('uses the time zone of an imported entry, summer time included', () => {
    homeTimeZone.value = 'Asia/Tokyo'
    const timezone = 'Europe/Berlin'
    expect(shown({ timestamp: 1376231400000, timezone })).toBe('2013-08-11 16:30')
    expect(shown({ timestamp: Date.parse('2014-01-06T14:30:00Z'), timezone })).toBe('2014-01-06 15:30')
  })

  it('uses home time for the others, also when a time zone is unknown', () => {
    homeTimeZone.value = 'Europe/Berlin'
    expect(shown({ timestamp })).toBe('2026-05-11 00:30')
    expect(shown({ timestamp, timezone: 'Mars/Base' })).toBe('2026-05-11 00:30')
  })

  it('uses the clock of this device until there is a home', () => {
    expect(entryDate({ timestamp }).getTime()).toBe(timestamp)
  })

  it('works before 1970 and with a broken time', () => {
    expect(shown({ timestamp: Date.parse('1955-03-01T23:30:00Z'), utcOffset: 60 })).toBe('1955-03-02 00:30')
    expect(entryDate({ timestamp: NaN }).getTime()).toBeNaN()
  })
})

describe('zoneOffset', () => {
  it.each([
    ['Europe/Berlin', '2026-01-01T00:00:00Z', 60],
    ['Europe/Berlin', '2026-07-01T00:00:00Z', 120],
    ['America/New_York', '2026-07-01T00:00:00Z', -240],
    ['Asia/Kolkata', '1965-07-01T00:00:00.500Z', 330],
  ])('%s at %s', (zone, at, minutes) => {
    expect(zoneOffset(zone, Date.parse(at))).toBe(minutes)
  })
})

describe('movedTo', () => {
  it('keeps an entry on the clock it was written by', () => {
    homeTimeZone.value = 'Europe/Berlin'
    const entry = { timestamp: Date.parse('2026-05-10T22:30:00Z'), utcOffset: 60 }
    const moved = movedTo(entry, picked(2026, 5, 9, 8, 15))
    expect(moved).toEqual({ timestamp: Date.parse('2026-05-09T07:15:00Z'), utcOffset: 60 })
  })

  it('follows summer time at home, so the entry does not look foreign', () => {
    homeTimeZone.value = 'Europe/Berlin'
    const entry = { timestamp: Date.parse('2026-07-01T10:00:00Z'), utcOffset: 120 }
    const moved = movedTo(entry, picked(2026, 1, 15, 8, 0))
    expect(moved).toEqual({ timestamp: Date.parse('2026-01-15T07:00:00Z'), utcOffset: 60 })
    expect(foreignOffset(moved)).toBe('')
  })

  it('shows exactly the chosen time for entries that store no offset', () => {
    homeTimeZone.value = 'America/New_York'
    for (const timezone of [undefined, 'Asia/Tokyo']) {
      const moved = movedTo({ timestamp: 1376231400000, timezone }, picked(2014, 12, 31, 23, 59))
      expect(shown({ ...moved, timezone })).toBe('2014-12-31 23:59')
    }
  })
})

describe('clockMoment', () => {
  it('keeps what the clock showed, with and without a known offset', () => {
    expect(shown(clockMoment('2026-07-10T21:15:00', -240)!)).toBe('2026-07-10 21:15')
    expect(clockMoment('2026-07-10T21:15:00', -240)!.timestamp).toBe(Date.parse('2026-07-11T01:15:00Z'))
    expect(shown(clockMoment('2026-07-10T21:15:00')!)).toBe('2026-07-10 21:15')
    expect(clockMoment('0000-00-00T00:00:00')).toBeNull()
  })
})

describe('foreignOffset', () => {
  it('names the clock only if it differs from the one at home', () => {
    homeTimeZone.value = 'Europe/Berlin'
    const timestamp = Date.parse('2026-05-10T12:00:00Z')
    expect(foreignOffset({ timestamp })).toBe('')
    expect(foreignOffset({ timestamp, utcOffset: 120 })).toBe('')
    expect(foreignOffset({ timestamp, utcOffset: 60 })).toBe('UTC+1')
    expect(foreignOffset({ timestamp, utcOffset: 0 })).toBe('UTC')
    expect(foreignOffset({ timestamp, utcOffset: -210 })).toBe('UTC−3:30')
    expect(foreignOffset({ timestamp, timezone: 'Asia/Tokyo' })).toBe('UTC+9')
  })
})
