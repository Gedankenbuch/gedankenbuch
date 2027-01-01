import { ref } from 'vue'
import type { Entry } from '@/types'
import { localDateKey, localDay } from './localDate'

/**
 * An entry belongs to the day, and shows the time, of the clock where it was
 * written, whatever time zone this device is in. New entries store how far that
 * clock was from UTC, and those imported from Journey the name of its time zone.
 * For the others it is the clock of the diary's home.
 *
 * `entryDate(entry)` is therefore a Date whose local year, month, day and hour
 * are those of that clock. Use it, never `new Date(entry.timestamp)`, for
 * everything that shows, groups or compares days of entries. It is not the
 * moment the entry was written at.
 */
export type EntryMoment = Pick<Entry, 'timestamp' | 'utcOffset' | 'timezone'>

/** The same with the offset known */
export type FixedMoment = { timestamp: number; utcOffset: number }

/** The fields of an entry that `entryTime` needs. */
export const momentOf = ({ timestamp, utcOffset, timezone }: EntryMoment): EntryMoment => ({
  timestamp,
  utcOffset,
  timezone,
})

const MINUTE = 60_000

/** Name of the diary's home time zone; empty until there is one, which means that of this device. */
export const homeTimeZone = ref('')

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Minutes this device's clock is ahead of UTC. */
// Subtracted from 0, as negating it would give -0 for UTC
export const deviceOffset = (timestamp: number) => 0 - new Date(timestamp).getTimezoneOffset()

const known = new Map<string, boolean>()

export function isTimeZone(name: string): boolean {
  let valid = known.get(name)
  if (valid === undefined) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: name })
      valid = true
    } catch {
      valid = false
    }
    known.set(name, valid)
  }
  return valid
}

const formats = new Map<string, Intl.DateTimeFormat>()

/** Minutes the clock of a time zone is ahead of UTC. */
export function zoneOffset(timeZone: string, timestamp: number): number {
  let format = formats.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      era: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formats.set(timeZone, format)
  }
  const parts = Object.fromEntries(
    format.formatToParts(timestamp).map(({ type, value }) => [type, value]),
  )
  const year = parts.era === 'BC' ? 1 - Number(parts.year) : Number(parts.year)
  const clock = new Date(0)
  clock.setUTCFullYear(year, Number(parts.month) - 1, Number(parts.day))
  clock.setUTCHours(Number(parts.hour), Number(parts.minute), Number(parts.second))
  return (clock.getTime() - Math.floor(timestamp / 1000) * 1000) / MINUTE
}

/** `timeZone` or, if that is empty or no time zone this browser knows, the home of the diary. */
function namedOffset(timeZone: string | undefined, timestamp: number): number {
  for (const zone of [timeZone, homeTimeZone.value]) {
    if (zone && isTimeZone(zone)) return zoneOffset(zone, timestamp)
  }
  return deviceOffset(timestamp)
}

/** Minutes the entry's clock was ahead of UTC. */
export const offsetOf = ({ timestamp, utcOffset, timezone }: EntryMoment) =>
  utcOffset ?? namedOffset(timezone, timestamp)

/** `entryDate` in milliseconds, to sort entries by and to compare with local days. */
export function entryTime(entry: EntryMoment): number {
  const { timestamp } = entry
  // Rare damage, such as an entry without a time, is for the caller to handle
  if (!Number.isFinite(timestamp)) return timestamp
  const offset = offsetOf(entry)
  if (offset === deviceOffset(timestamp)) return timestamp
  const clock = new Date(timestamp + offset * MINUTE)
  const local = new Date(2000, 0, 1)
  local.setFullYear(clock.getUTCFullYear(), clock.getUTCMonth(), clock.getUTCDate())
  return local.setHours(
    clock.getUTCHours(),
    clock.getUTCMinutes(),
    clock.getUTCSeconds(),
    clock.getUTCMilliseconds(),
  )
}

export const entryDate = (entry: EntryMoment): Date => new Date(entryTime(entry))

export const newestFirst = (a: EntryMoment, b: EntryMoment) => entryTime(b) - entryTime(a)
export const oldestFirst = (a: EntryMoment, b: EntryMoment) => entryTime(a) - entryTime(b)

/**
 * The fields that make an entry show `picked`, a time chosen on this device as
 * in `entryDate`. The entry stays in the time zone it was in.
 */
export function movedTo(entry: EntryMoment, picked: number): FixedMoment {
  const clock = picked + deviceOffset(picked) * MINUTE
  let utcOffset = offsetOf(entry)
  // Where the time zone is known, the clocks may have changed between the two times
  const zone = [entry.timezone, undefined].find(
    (name) => namedOffset(name, entry.timestamp) === utcOffset,
  )
  if (zone || namedOffset(undefined, entry.timestamp) === utcOffset) {
    const guess = namedOffset(zone, clock - utcOffset * MINUTE)
    utcOffset = namedOffset(zone, clock - guess * MINUTE)
  }
  return { timestamp: clock - utcOffset * MINUTE, utcOffset }
}

/**
 * The time of a new entry about a day (YYYY-MM-DD, on this device): now for
 * today, and unknown for any other. At noon, no difference between clocks moves
 * it to another day. Those written later in the day come later.
 */
export function newEntryTime(day?: string): Pick<Entry, 'timestamp' | 'timeUnknown'> {
  const now = Date.now()
  const today = localDateKey(now)
  if (!day || day === today) return { timestamp: now }
  const minuteOfDay = Math.floor((now - localDay(today).getTime()) / MINUTE)
  // A day has at most 1500 minutes, which are 60 seconds here
  return { timestamp: localDay(day).setHours(12, 0, 0, minuteOfDay * 40), timeUnknown: true }
}

/**
 * The moment a clock showed `clock` ("2026-05-01T09:30:00"), such as that of a
 * camera. Without `utcOffset` the clock's time zone is unknown and this device's
 * is taken, which keeps the time it showed. Null if it is no time.
 */
export function clockMoment(clock: string, utcOffset?: number): FixedMoment | null {
  if (utcOffset === undefined) {
    const timestamp = new Date(clock).getTime()
    return Number.isNaN(timestamp) ? null : { timestamp, utcOffset: deviceOffset(timestamp) }
  }
  const timestamp = Date.parse(`${clock}Z`) - utcOffset * MINUTE
  return Number.isNaN(timestamp) ? null : { timestamp, utcOffset }
}

/** "UTC+1" if the entry's clock differs from the one at home at that moment, or else empty. */
export function foreignOffset(entry: EntryMoment): string {
  if (!Number.isFinite(entry.timestamp)) return ''
  const offset = offsetOf(entry)
  if (offset === namedOffset(undefined, entry.timestamp)) return ''
  const total = Math.round(Math.abs(offset))
  if (!total) return 'UTC'
  const minutes = total % 60 ? `:${String(total % 60).padStart(2, '0')}` : ''
  return `UTC${offset < 0 ? '−' : '+'}${Math.floor(total / 60)}${minutes}`
}
