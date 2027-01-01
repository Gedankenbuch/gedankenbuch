/** "3 – 17 June 2025", or a single date when both are on the same day. */
export function formatDateSpan(start: number, end: number, locale: string): string {
  const format = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  // In every current browser, but not in the TypeScript library this app targets
  return (format as unknown as { formatRange(a: number, b: number): string }).formatRange(
    start,
    end,
  )
}

/** Local date in the format a date input takes. */
export function toDateInput(timestamp: number): string {
  const d = new Date(timestamp)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}
