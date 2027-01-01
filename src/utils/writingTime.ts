import { localDateKey } from './localDate'

/** A new day begins here: whoever writes at 1 a.m. is still in the evening before. */
const DAY_START = 5
const NOON = 12
const EVENING = 18

/** Without an entry for longer than this, it has been quiet in the diary. */
const QUIET_DAYS = 14

/**
 * What someone who writes now probably writes about: the day that is ending, the
 * day before, something that just happened, or all that was since the last entry.
 */
export type WritingAbout = 'today' | 'yesterday' | 'now' | 'back'

function hoursBefore(at: number | Date, hours: number): Date {
  const d = new Date(at)
  // By the clock, so that it also holds when the clocks change
  d.setHours(d.getHours() - hours)
  return d
}

/** The day someone is in at that moment, as YYYY-MM-DD. It lasts until early morning. */
export function livedDay(at: number | Date): string {
  return localDateKey(hoursBefore(at, DAY_START))
}

function dayBefore(at: number | Date): string {
  const d = hoursBefore(at, DAY_START)
  d.setDate(d.getDate() - 1)
  return localDateKey(d)
}

/** `entryTimes` are the times of the other entries, as far as they are known. */
export function writingAbout(now: number | Date, entryTimes: number[]): WritingAbout {
  const time = +now
  const past = entryTimes.filter((t) => t <= time)
  if (past.length) {
    const quietSince = new Date(now)
    quietSince.setDate(quietSince.getDate() - QUIET_DAYS)
    if (past.every((t) => t < +quietSince)) return 'back'
  }

  const hour = new Date(now).getHours()
  if (hour >= EVENING || hour < DAY_START) return 'today'
  if (hour >= NOON) return 'now'
  // Yesterday is told already if there is an entry from that evening
  const yesterday = dayBefore(now)
  const isTold = past.some((t) => {
    const h = new Date(t).getHours()
    return livedDay(t) === yesterday && (h >= EVENING || h < DAY_START)
  })
  return isTold ? 'now' : 'yesterday'
}

/** Whether an entry finished now is about these days, rather than about long ago. */
export function isRecent(entryTime: number | Date, now: number | Date): boolean {
  const day = livedDay(entryTime)
  if (day === livedDay(now)) return true
  // In the morning, an entry about yesterday can carry yesterday's date
  const hour = new Date(now).getHours()
  return hour >= DAY_START && hour < NOON && day === dayBefore(now)
}
