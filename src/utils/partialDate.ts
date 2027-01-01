/**
 * Dates of which only a part may be known, such as a birthday without the
 * year. Stored as text, in the forms of ISO 8601:
 *   1985-06-12, 1985-06, 1985, --06-12 (12 June, year unknown), --06
 */
export interface PartialDate {
  year?: number
  month?: number
  day?: number
}

const PATTERN = /^(?:(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?|--(\d{2})(?:-(\d{2}))?)$/

/** Days in a month. Without a year, February may have 29. */
export function daysInMonth(month: number, year = 2000): number {
  const d = new Date(2000, month, 0)
  d.setFullYear(year, month, 0)
  return d.getDate()
}

export function parsePartialDate(text: string | undefined): PartialDate | null {
  const m = PATTERN.exec(text ?? '')
  if (!m) return null
  const num = (s: string | undefined) => (s === undefined ? undefined : Number(s))
  const date: PartialDate = { year: num(m[1]), month: num(m[2] ?? m[4]), day: num(m[3] ?? m[5]) }
  return isValidPartialDate(date) ? date : null
}

/** True if the parts make a date: a day needs a month, and must exist in it. */
export function isValidPartialDate({ year, month, day }: PartialDate): boolean {
  if (year === undefined && month === undefined) return false
  if (year !== undefined && !(Number.isInteger(year) && year >= 1 && year <= 9999)) return false
  if (month === undefined) return day === undefined
  if (!(Number.isInteger(month) && month >= 1 && month <= 12)) return false
  return (
    day === undefined || (Number.isInteger(day) && day >= 1 && day <= daysInMonth(month, year))
  )
}

export function toPartialDateText({ year, month, day }: PartialDate): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const tail = [month, day].filter((n) => n !== undefined).map((n) => two(n!))
  return year === undefined
    ? `--${tail.join('-')}`
    : [String(year).padStart(4, '0'), ...tail].join('-')
}

/** The date in words, with only the known parts. Empty if it can't be read. */
export function formatPartialDate(text: string | undefined, locale: string): string {
  const date = parsePartialDate(text)
  if (!date) return ''
  const { year, month, day } = date
  const d = new Date(2000, (month ?? 1) - 1, day ?? 1)
  d.setFullYear(year ?? 2000)
  return d.toLocaleDateString(locale, {
    year: year === undefined ? undefined : 'numeric',
    month: month === undefined ? undefined : 'long',
    day: day === undefined ? undefined : 'numeric',
  })
}

/** First and last day a partial date can mean, as comparable text. */
function dayRange(text: string | undefined): [string, string] | null {
  const date = parsePartialDate(text)
  if (date?.year === undefined) return null
  const { year, month, day } = date
  const last = month ?? 12
  return [
    toPartialDateText({ year, month: month ?? 1, day: day ?? 1 }),
    toPartialDateText({ year, month: last, day: day ?? daysInMonth(last, year) }),
  ]
}

/** True if each given date has a year and the period doesn't end before it starts. */
export function isValidPeriod(start: string, end: string): boolean {
  const from = dayRange(start)
  const to = dayRange(end)
  if ((start && !from) || (end && !to)) return false
  return !from || !to || from[0] <= to[1]
}

/** "1994 – March 1998", or a single date when only one is known. */
export function formatPeriod(
  start: string | undefined,
  end: string | undefined,
  locale: string,
): string {
  const parts = [formatPartialDate(start, locale), formatPartialDate(end, locale)]
  return [...new Set(parts.filter(Boolean))].join(' – ')
}
