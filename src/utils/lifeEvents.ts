/**
 * Milestones and periods as the life view shows them. A milestone is an entry
 * marked as one; a period is a collection that lasted for a while. The dates
 * of a period may be known only by month or year, so they are kept as partial
 * dates (see partialDate.ts) and compared as numbers of the form yyyymmdd.
 */
import { entryTime } from './entryTime'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import { daysInMonth, isValidPartialDate, parsePartialDate, type PartialDate } from './partialDate'
import { htmlToSearchText } from './textSearch'

type DatedYear = PartialDate & { year: number }

export interface LifeEvent {
  /** Of the entry or the page */
  id: string
  kind: 'milestone' | 'period'
  title: string
  restricted: boolean
  start: DatedYear
  end?: DatedYear
  /** It hasn't ended yet, and `to` is today */
  ongoing?: boolean
  /** A long stretch of life, drawn beside the years it covers */
  chapter?: boolean
  /** Lasts for more than a year: a chapter unless switched off */
  long?: boolean
  /** First and last day it can have been on */
  from: number
  to: number
}

/** Years before this are taken for typing mistakes. */
export const MIN_YEAR = 1800

/** Kinds of collections that can cover a period. */
export const hasPeriod = (kind: string) =>
  kind === 'journey' || kind === 'other' || kind === 'person'

/** A year between two day keys */
const ONE_YEAR = 10000

export const dayKey = (year: number, month: number, day: number) => year * 10000 + month * 100 + day

const firstDay = (d: DatedYear) => dayKey(d.year, d.month ?? 1, d.day ?? 1)
function lastDay(d: DatedYear): number {
  const month = d.month ?? 12
  return dayKey(d.year, month, d.day ?? daysInMonth(month, d.year))
}

function parseDated(text: string | undefined): DatedYear | null {
  const date = parsePartialDate(text)
  if (!date || date.year === undefined || !isValidPartialDate(date)) return null
  return date.year >= MIN_YEAR ? (date as DatedYear) : null
}

/** A birthday that can begin a life: it needs a year. */
export const parseBirth = (born: string | undefined): DatedYear | null => parseDated(born)

/**
 * Whether it began before the person was born. One of which only the year is
 * known may have begun after the birth in that year, so it doesn't count.
 */
export const isBeforeBirth = ({ start }: LifeEvent, birth: DatedYear) =>
  lastDay(start) < firstDay(birth)

/** The local day of a time. */
function dayOf(timestamp: number): DatedYear {
  const d = new Date(timestamp)
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
}

/** What to call an entry in a list. */
export function milestoneTitle(entry: Entry): string {
  return entry.title || htmlToSearchText(entry.content).trim().slice(0, 120)
}

/** An entry marked as a milestone. `title` is what to call it in the list. */
export function toMilestone(entry: Entry, title: string): LifeEvent {
  const start = dayOf(entryTime(entry))
  return {
    id: entry._id,
    kind: 'milestone',
    title,
    restricted: !!entry.restricted,
    start,
    from: firstDay(start),
    to: lastDay(start),
  }
}

/** Times (as `entryTime`) of the first and last of some entries, which are oldest first. */
export const spanOf = (entries: { timestamp: number }[] = []): [number, number] | undefined =>
  entries.length ? [entries[0].timestamp, entries.at(-1)!.timestamp] : undefined

/**
 * The period a collection covers, or null if it has none. A journey without
 * one of its own lasts from its first entry to its last, and one that only has
 * a start until its last entry.
 */
export function toPeriod(page: Page, entrySpan?: [number, number]): LifeEvent | null {
  if (!hasPeriod(page.kind)) return null
  let start = parseDated(page.start) ?? parseDated(page.end)
  let end = parseDated(page.end)
  if (!start && page.kind === 'journey' && entrySpan) {
    start = dayOf(entrySpan[0])
    end = dayOf(entrySpan[1])
  } else if (start && !end && page.kind === 'journey' && !page.ongoing && entrySpan) {
    const [first, last] = entrySpan.map(dayOf)
    // An entry from years later is about the journey, not from it
    if (firstDay(last) - firstDay(start) < ONE_YEAR) {
      const isInStart = firstDay(first) >= firstDay(start) && firstDay(first) <= lastDay(start)
      // "November" is told better by the days of its entries
      if (start.day === undefined && isInStart) start = first
      end = start.day === undefined ? { year: last.year, month: start.month && last.month } : last
    }
  }
  if (!start) return null
  const from = firstDay(start)
  const ongoing = !!page.ongoing && !!page.start && !end
  if (end && lastDay(end) < firstDay(start)) end = null
  const isSame = end && firstDay(end) === firstDay(start) && lastDay(end) === lastDay(start)
  const to = ongoing ? Math.max(from, lastDay(dayOf(Date.now()))) : lastDay(end ?? start)
  // The entries of a journey may reach far beyond it, so its own dates decide
  const hasOwnEnd = !!page.end || ongoing
  const isLong = (hasOwnEnd || (!!page.start && !end)) && to - from >= ONE_YEAR
  return {
    id: page._id,
    kind: 'period',
    title: page.title,
    restricted: !!page.restricted,
    start,
    end: end && !isSame ? end : undefined,
    ongoing,
    chapter: page.chapter ?? isLong,
    long: isLong,
    from,
    to,
  }
}

export const overlaps = (e: LifeEvent, from: number, to: number) => e.from <= to && e.to >= from

/** Whether the month of the start is known, so it can be put in one. */
export const hasMonth = (e: LifeEvent) => e.start.month !== undefined

/** Days of a month that the event covers, as [first, last], or null. */
export function daysCovered(e: LifeEvent, year: number, month: number): [number, number] | null {
  // Without a month, every day of the year would be marked
  if (!hasMonth(e)) return null
  const last = daysInMonth(month, year)
  if (!overlaps(e, dayKey(year, month, 1), dayKey(year, month, last))) return null
  return [
    e.from < dayKey(year, month, 1) ? 1 : e.from % 100,
    e.to > dayKey(year, month, last) ? last : e.to % 100,
  ]
}

/**
 * "16 Aug 2014", "1995" or "4 – 22 Jul 2024". A period across years is told by
 * its months, "Dec 2023 – Jan 2024": with days it leaves a phone no room for
 * the title. Under a heading with the year of the start, `underYear` leaves out
 * a year that would only repeat it.
 */
export function formatEventDates(
  { start, end }: Pick<LifeEvent, 'start' | 'end'>,
  locale: string,
  underYear = false,
): string {
  const isRepeated =
    underYear &&
    start.month !== undefined &&
    (!end || (end.year === start.year && end.month !== undefined))
  const format = (d: DatedYear) =>
    new Intl.DateTimeFormat(locale, {
      year: isRepeated ? undefined : 'numeric',
      month: d.month === undefined ? undefined : 'short',
      day: d.day === undefined ? undefined : 'numeric',
    })
  const date = (d: DatedYear) => new Date(d.year, (d.month ?? 1) - 1, d.day ?? 1)
  if (!end) return format(start).format(date(start))
  if (start.year !== end.year && (start.day !== undefined || end.day !== undefined)) {
    const withoutDay = (d: DatedYear) => ({ year: d.year, month: d.month })
    return formatEventDates({ start: withoutDay(start), end: withoutDay(end) }, locale)
  }
  const sameParts =
    (start.month === undefined) === (end.month === undefined) &&
    (start.day === undefined) === (end.day === undefined)
  if (sameParts) {
    // In every current browser, but not in the TypeScript library this app targets
    return (format(start) as unknown as { formatRange(a: Date, b: Date): string }).formatRange(
      date(start),
      date(end),
    )
  }
  return `${format(start).format(date(start))} – ${format(end).format(date(end))}`
}
