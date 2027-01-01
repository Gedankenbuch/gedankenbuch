import { describe, expect, it } from 'vitest'
import { moonAt, placeInTimeZone, seasonAt, skyAt, sunTimes } from '../sky'

const at = (iso: string) => Date.parse(iso)

describe('moon phase', () => {
  // Times published for these moons
  it.each([
    ['2024-04-08T18:21Z', 0],
    ['2024-01-04T03:30Z', 0.75],
    ['2025-03-14T06:55Z', 0.5],
    ['2026-08-12T17:37Z', 0],
  ])('matches the real moon at %s', (when, phase) => {
    const off = Math.abs(skyAt(at(when), 'winter').phase - phase)
    expect(Math.min(off, 1 - off)).toBeLessThan(0.003)
  })
})

describe('sun', () => {
  // Hours are counted from solar noon, so the tests don't depend on the time zone they run in
  const noon = (season: 'summer' | 'winter') => {
    const start = at(season === 'summer' ? '2026-06-21T00:00Z' : '2026-12-22T00:00Z')
    const minutes = Array.from({ length: 1440 }, (_, i) => start + i * 60_000)
    return minutes.reduce((best, m) =>
      skyAt(m, season).sun.altitude > skyAt(best, season).sun.altitude ? m : best,
    )
  }
  const hour = 3_600_000

  it('crosses from left to right and is up longer in summer', () => {
    const summer = noon('summer')
    expect(skyAt(summer - 5 * hour, 'summer').sun.x).toBeLessThan(0)
    expect(skyAt(summer + 5 * hour, 'summer').sun.x).toBeGreaterThan(0)
    expect(skyAt(summer + 7 * hour, 'summer').night).toBe(0)
    expect(skyAt(noon('winter') + 7 * hour, 'winter').night).toBe(1)
  })

  it('stands as high on the screen at noon in every season', () => {
    expect(skyAt(noon('summer'), 'summer').sun.y).toBeCloseTo(0.89, 2)
    expect(skyAt(noon('winter'), 'winter').sun.y).toBeCloseTo(0.89, 2)
  })

  it('gives a chosen season its own length of day, whatever the date', () => {
    expect(skyAt(noon('winter') + 6 * hour, 'summer').night).toBe(0)
  })

  it('is opposite a full moon', () => {
    const midnight = noon('winter') + 12 * hour + 2 * 24 * hour // full moon of 24 December 2026
    const sky = skyAt(midnight, 'winter')
    expect(sky.sun.altitude).toBeLessThan(-50)
    expect(sky.moon.altitude).toBeGreaterThan(50)
  })
})

it('knows the season of a date', () => {
  expect(seasonAt(at('2026-12-27T12:00Z'))).toBe('winter')
  expect(seasonAt(at('2026-04-10T12:00Z'))).toBe('spring')
  expect(seasonAt(at('2026-07-10T12:00Z'))).toBe('summer')
  expect(seasonAt(at('2026-10-10T12:00Z'))).toBe('autumn')
})

describe('sunrise and sunset', () => {
  // By the clock, as "today" is another day in some of the time zones the tests can run in
  const minutesOff = (ms: number, iso: string) => {
    const off = Math.abs(ms - at(iso)) / 60_000
    return Math.min(off, Math.abs(off - 24 * 60))
  }

  // Published times, given in UTC
  it.each([
    ['Greenwich, March', 51.48, 0, '2026-03-20T12:00Z', '2026-03-20T06:03Z', '2026-03-20T18:13Z'],
    ['Berlin, June', 52.52, 13.4, '2026-06-21T12:00Z', '2026-06-21T02:43Z', '2026-06-21T19:33Z'],
    [
      'Berlin, December',
      52.52,
      13.4,
      '2026-12-27T12:00Z',
      '2026-12-27T07:17Z',
      '2026-12-27T14:58Z',
    ],
  ])('is right within three minutes: %s', (_, latitude, longitude, day, rise, set) => {
    const times = sunTimes(at(day), { latitude, longitude })!
    expect(minutesOff(times.rise, rise)).toBeLessThan(3)
    expect(minutesOff(times.set, set)).toBeLessThan(3)
  })

  it('has no times where the sun stays down', () => {
    expect(sunTimes(at('2026-12-21T12:00Z'), { latitude: 75, longitude: 20 })).toBeNull()
  })

  it('ignores a place in another time zone', () => {
    const east = -new Date(2026, 0, 1).getTimezoneOffset() / 4
    const now = at('2026-12-27T12:00Z')
    const near = { latitude: 50, longitude: east + 5 }
    expect(placeInTimeZone(near, now)).toBe(near)
    expect(placeInTimeZone({ latitude: 50, longitude: east + 90 }, now)).toBeUndefined()
    expect(placeInTimeZone(undefined, now)).toBeUndefined()
  })
})

it('names the phase of the moon', () => {
  expect(moonAt(at('2026-12-24T01:28Z'))).toMatchObject({ name: 'full' })
  expect(moonAt(at('2024-04-08T18:21Z')).name).toBe('new')
  expect(moonAt(at('2024-01-04T03:30Z')).name).toBe('lastQuarter')
  const today = moonAt(at('2026-12-27T14:00Z'))
  expect(today.name).toBe('waningGibbous')
  expect(today.lit).toBeCloseTo(0.86, 1)
})
