const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** "3 hours ago", "5 days ago", or the date after a month. Null within the last hour. */
export function timeAgo(at: number, now: number, locale: string): string | null {
  const passed = now - at
  if (passed < HOUR) return null
  if (passed > 30 * DAY) return new Date(at).toLocaleDateString(locale, { dateStyle: 'medium' })
  const format = new Intl.RelativeTimeFormat(locale)
  return passed < DAY
    ? format.format(-Math.floor(passed / HOUR), 'hour')
    : format.format(-Math.floor(passed / DAY), 'day')
}
