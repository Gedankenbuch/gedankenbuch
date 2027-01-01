import { daysInMonth, parsePartialDate } from './partialDate'

/**
 * Whether a birthday, stored as a partial date, falls on the day. Someone born
 * on 29 February has it on the 28th in years without one.
 */
export function isBirthday(born: string | undefined, on: Date): boolean {
  const date = parsePartialDate(born)
  if (date?.month === undefined || date.day === undefined) return false
  if (date.month !== on.getMonth() + 1) return false
  return Math.min(date.day, daysInMonth(date.month, on.getFullYear())) === on.getDate()
}

/**
 * How old someone was when they died, or null if the dates are not known well
 * enough to tell.
 */
export function ageAtDeath(born: string | undefined, died: string | undefined): number | null {
  const from = parsePartialDate(born)
  const to = parsePartialDate(died)
  if (from?.year === undefined || to?.year === undefined) return null
  const years = to.year - from.year
  if (from.month === undefined || to.month === undefined) return null
  if (from.month !== to.month) return atLeastZero(years - (to.month < from.month ? 1 : 0))
  if (from.day === undefined || to.day === undefined) return null
  return atLeastZero(years - (to.day < from.day ? 1 : 0))
}
const atLeastZero = (n: number) => (n < 0 ? null : n)

/** Years since the birth on a birthday, or null without a year or in the first one. */
export function yearsSinceBirth(born: string | undefined, on: Date): number | null {
  const year = parsePartialDate(born)?.year
  return year !== undefined && year < on.getFullYear() ? on.getFullYear() - year : null
}
