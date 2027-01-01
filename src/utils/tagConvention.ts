/**
 * How tags of collections are best named: a journey's by place, year and month
 * ("Albanien 2022-09"), a person's by the full name. The name of the collection
 * is something else: what the diary's keeper calls the person, such as "Dad",
 * or a title that tells what the journey was about. It is only a suggestion,
 * any other tag works as well.
 */
import type { Page } from '@/types/page'
import { toPeriod } from './lifeEvents'
import { daysInMonth } from './partialDate'
import { foldText } from './textSearch'

const YEAR = '(?:1[89]|20)\\d{2}'
const MONTH = '(?:0?[1-9]|1[0-2])'
const MONTH_NAMES = ['en', 'de']
  .flatMap((locale) =>
    (['long', 'short'] as const).flatMap((month) =>
      Array.from({ length: 12 }, (_, i) =>
        new Date(2000, i, 1).toLocaleDateString(locale, { month }).replace(/\.$/, ''),
      ),
    ),
  )
  // The longest first, so "September" isn't read as "Sep"
  .sort((a, b) => b.length - a.length)
  .join('|')
const DATE = new RegExp(
  `(?<!\\d)(?:${YEAR}[-./]${MONTH}(?!\\d)|${MONTH}[-./]${YEAR}(?!\\d)|${YEAR}(?!\\d))` +
    `|(?<!\\p{L})(?:${MONTH_NAMES})\\.?\\s*${YEAR}(?!\\d)`,
  'giu',
)

/** Year and month at the end; "(2)" tells apart two journeys of one month */
const JOURNEY_TAG = /\S (\d{4})-(0[1-9]|1[0-2])(?: \(\d+\))?$/

/** Where a journey went, from its name or tag: "Albanien 2022-09" is "Albanien". */
export function destinationOf(name: string): string {
  return name
    .replace(JOURNEY_TAG, (match) => match[0])
    .replace(DATE, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:_/·–—-]+|[\s,;:_/·–—-]+$/g, '')
}

export function journeyTag(name: string, year?: number, month?: number): string {
  const destination = destinationOf(name)
  if (!destination || !year || !month) return name.trim()
  return `${destination} ${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
}

/**
 * The place a journey went to, from the addresses of its entries: the one in
 * its tag if it is a place among them, otherwise the country that most are in.
 * Undefined if they don't tell, also if they are spread over many countries.
 */
export function placeOf(tag: string, addresses: string[]): string | undefined {
  const split = addresses.map((address) => address.split(',').map((part) => part.trim()))
  // Not house numbers, postal codes or coordinates
  const isName = (part: string) => /\p{L}/u.test(part) && !/\p{N}/u.test(part)

  const named = foldText(destinationOf(tag))
  const inTag = split.flat().find((part) => isName(part) && foldText(part) === named)
  if (inTag) return inTag

  // An address ends with the country; a single part may be any place
  const countries = split
    .filter((parts) => parts.length > 1)
    .map((parts) => parts.at(-1)!)
    .filter(isName)
  const counts = new Map<string, number>()
  for (const country of countries) counts.set(country, (counts.get(country) ?? 0) + 1)
  const [most] = [...counts].sort((a, b) => b[1] - a[1])
  return most && most[1] > countries.length / 2 ? most[0] : undefined
}

/** `tag`, or the first of "tag (2)", "tag (3)" and so on that isn't taken. */
export function freeTag(tag: string, isTaken: (tag: string) => boolean): string {
  let free = tag
  for (let n = 2; isTaken(free); n++) free = `${tag} (${n})`
  return free
}

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

export interface TagAdjustment {
  /** The better tag, or the present one if only the diary's keeper knows it */
  tag: string
  /** For a person, what to call them on the page and in entries */
  title?: string
}

/**
 * How the tag of a collection could follow the convention, or null if it does,
 * if it was kept on purpose, or if nothing better can be told yet.
 */
export function tagAdjustment(
  page: Page,
  entrySpan: [number, number] | undefined,
  /** Whether another collection has the tag */
  isTaken: (tag: string) => boolean,
  /** Where its entries were written */
  addresses: string[] = [],
): TagAdjustment | null {
  const { tag, kind } = page
  if (!tag || page.tagKept === tag) return null

  if (kind === 'journey') {
    // With a year it tells the journey from others, however it is written
    if (tag.search(DATE) !== -1) return null
    const start = toPeriod(page, entrySpan)?.start
    // The title may say anything, such as "Getting back to diving"
    const name = placeOf(tag, addresses) || destinationOf(tag)
    if (!start?.month || !name) return null
    return { tag: freeTag(journeyTag(name, start.year, start.month), isTaken) }
  }

  if (kind === 'person' && !page.self && wordCount(tag) < 2) {
    const title = page.title.trim()
    if (wordCount(title) < 2) return { tag, title: title || tag }
    // The page has the full name, so the tag may be what they are called. A
    // first name can stay out: people are found by it anyway.
    const isPart = title.toLowerCase().split(/\s+/).includes(tag.toLowerCase())
    return { tag: title, title: isPart ? title : tag }
  }
  return null
}

const DAY = 24 * 60 * 60 * 1000
/** Entries about a journey are also written on the days around it */
const DAYS_AROUND = 3

/**
 * Whether something at that time can belong to a journey. True if nothing is
 * known about when the journey was.
 */
export function isDuringJourney(
  page: Page,
  entrySpan: [number, number] | undefined,
  time: number,
): boolean {
  const period = toPeriod(page, entrySpan)
  let days = period && [period.from, period.to]
  if (!days) {
    const [, year, month] = (JOURNEY_TAG.exec(page.tag ?? '') ?? []).map(Number)
    if (!year) return true
    const inMonth = (day: number) => year * 10000 + month * 100 + day
    days = [inMonth(1), inMonth(daysInMonth(month, year))]
  }
  const dateOf = (key: number, offset: number) =>
    new Date(Math.floor(key / 10000), (Math.floor(key / 100) % 100) - 1, (key % 100) + offset)
  const from = dateOf(days[0], 0).getTime() - DAYS_AROUND * DAY
  const to = dateOf(days[1], 1).getTime() + DAYS_AROUND * DAY
  return time >= from && time < to
}
