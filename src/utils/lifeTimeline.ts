/** Groups the diary's entries by year, month and day for the life view. */
import { MIN_YEAR } from './lifeEvents'

export interface EntryHead {
  id: string
  timestamp: number
}

export interface MonthSummary {
  count: number
  /** Newest entry of each day that has any, by day of the month */
  days: Map<number, string>
}

export interface YearSummary {
  count: number
  /** By month, 1 to 12 */
  months: Map<number, MonthSummary>
}

export interface LifePeriod {
  year?: number
  month?: number
}

/** Earliest year to look at. */
export const FIRST_YEAR = MIN_YEAR

/** Uses local time, like the calendar. `heads` must be sorted newest first. */
export function summarizeYears(heads: EntryHead[]): Map<number, YearSummary> {
  const years = new Map<number, YearSummary>()
  for (const { id, timestamp } of heads) {
    const date = new Date(timestamp)
    let year = years.get(date.getFullYear())
    if (!year) years.set(date.getFullYear(), (year = { count: 0, months: new Map() }))
    let month = year.months.get(date.getMonth() + 1)
    if (!month) year.months.set(date.getMonth() + 1, (month = { count: 0, days: new Map() }))
    year.count++
    month.count++
    if (!month.days.has(date.getDate())) month.days.set(date.getDate(), id)
  }
  return years
}

/** First years of the decades from the one of `newest` back to the one of `oldest`. */
export function decadesBetween(newest: number, oldest: number): number[] {
  const decades = []
  for (let d = decadeOf(newest); d >= decadeOf(oldest); d -= 10) decades.push(d)
  return decades
}

export function decadeOf(year: number): number {
  return Math.floor(year / 10) * 10
}

/** The period in the page's address; anything that isn't a past or current one is ignored. */
export function parsePeriod(query: Record<string, unknown>, now = new Date()): LifePeriod {
  const year = Number(query.year)
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > now.getFullYear()) return {}
  const month = Number(query.month)
  if (!Number.isInteger(month) || month < 1 || month > 12) return { year }
  if (year === now.getFullYear() && month > now.getMonth() + 1) return { year }
  return { year, month }
}
