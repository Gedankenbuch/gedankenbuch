import type { LifeEvent } from './lifeEvents'
import { daysBetween } from './dayRange'
import { localDateKey, localDay } from './localDate'

/** From 20250603 to "2025-06-03" */
const toText = (key: number) =>
  String(key)
    .padStart(8, '0')
    .replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')

/**
 * The day (YYYY-MM-DD) to suggest for a new entry of a collection. If its
 * period is over, that is the first day without an entry, as an entry added
 * later fills a gap; if every day has one, the last. Otherwise it is today.
 *
 * `underWay`: the period only lasts until the last entry so far, so with one
 * from yesterday it may well go on today.
 */
export function newEntryDay(
  period: Pick<LifeEvent, 'from' | 'to'> | null,
  timestamps: number[],
  { underWay = false, now = Date.now() } = {},
): string {
  const today = localDateKey(now)
  if (!period) return today
  const first = toText(period.from)
  const last = toText(period.to)
  const latest = localDay(last)
  if (underWay) latest.setDate(latest.getDate() + 1)
  if (localDateKey(latest) >= today) return today
  const written = new Set(timestamps.map(localDateKey))
  const days = daysBetween(first, last)
  // Too long to go through day by day
  if (!days.length) return first
  return days.find((day) => !written.has(day)) ?? last
}
