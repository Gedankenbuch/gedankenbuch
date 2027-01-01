/** Longer periods aren't worth showing day by day. */
const MAX_DAYS = 400

/** Noon of a day (YYYY-MM-DD). */
export const noonOf = (day: string): Date => new Date(`${day}T12:00:00`)

/** Every day from one to another as YYYY-MM-DD; none if that is no period or a very long one. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = []
  // UTC has no days of 23 or 25 hours
  const date = new Date(`${from}T00:00:00Z`)
  const end = new Date(`${to}T00:00:00Z`).getTime()
  if (!(end >= date.getTime()) || end - date.getTime() > MAX_DAYS * 86_400_000) return []
  for (; date.getTime() <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    days.push(date.toISOString().slice(0, 10))
  }
  return days
}
