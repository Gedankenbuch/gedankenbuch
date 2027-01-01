import { describe, expect, it } from 'vitest'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import {
  dayKey,
  daysCovered,
  formatEventDates,
  hasMonth,
  overlaps,
  toMilestone,
  toPeriod,
} from '../lifeEvents'

const page = (p: Partial<Page>): Page => ({
  _id: 'pages/1',
  kind: 'journey',
  title: 'x',
  content: '',
  ...p,
})
const period = (p: Partial<Page>) => toPeriod(page(p))!

describe('toMilestone', () => {
  it('is on the local day of its entry, also before 1970', () => {
    const entry = { _id: 'entries/1', timestamp: new Date(1941, 2, 12, 23).getTime() } as Entry
    const event = toMilestone(entry, 'Born')
    expect(event).toMatchObject({ title: 'Born', from: 19410312, to: 19410312 })
    expect(daysCovered(event, 1941, 3)).toEqual([12, 12])
    expect(formatEventDates(event, 'en')).toBe('Mar 12, 1941')
  })
})

describe('toPeriod', () => {
  it('covers the whole time a date without a day can mean', () => {
    expect(period({ start: '1995' })).toMatchObject({ from: 19950101, to: 19951231 })
    expect(period({ start: '2011-11', end: '2012-02' })).toMatchObject({
      from: 20111101,
      to: 20120229,
    })
    expect(period({ end: '2012' })).toMatchObject({ from: 20120101, to: 20121231 })
  })
  it('leaves out collections without a usable period', () => {
    expect(toPeriod(page({}))).toBeNull()
    expect(toPeriod(page({ start: '--06-12' }))).toBeNull()
    expect(toPeriod(page({ start: '0198' }))).toBeNull()
    expect(toPeriod(page({ kind: 'memoir', start: '1995' }))).toBeNull()
  })
  it('takes the period of a journey from its entries unless it has its own', () => {
    const span: [number, number] = [
      new Date(2024, 6, 4, 23).getTime(),
      new Date(2024, 6, 22, 1).getTime(),
    ]
    expect(toPeriod(page({}), span)).toMatchObject({ from: 20240704, to: 20240722 })
    expect(toPeriod(page({ start: '2004' }), span)?.start.year).toBe(2004)
    expect(toPeriod(page({ kind: 'other' }), span)).toBeNull()
  })

  it('lets a journey without an end last until its last entry', () => {
    const span: [number, number] = [
      new Date(2024, 6, 4, 12).getTime(),
      new Date(2024, 6, 22, 12).getTime(),
    ]
    const days = (p: Partial<Page>) => {
      const { from, to } = toPeriod(page(p), span)!
      return [from, to]
    }
    expect(days({ start: '2024-07-02' })).toEqual([20240702, 20240722])
    // The month alone would make the bar longer than the journey
    expect(days({ start: '2024-07' })).toEqual([20240704, 20240722])
    expect(days({ start: '2024-06' })).toEqual([20240601, 20240731])
    expect(days({ start: '2024-07-02', end: '2024-07-10' })).toEqual([20240702, 20240710])
    // Written long after, or tagged by mistake before it
    expect(days({ start: '2020-07-02' })).toEqual([20200702, 20200702])
    expect(days({ start: '2024-08-01' })).toEqual([20240801, 20240801])
    expect(days({ start: '2024-07-02', kind: 'other' })).toEqual([20240702, 20240702])
  })
  it('ignores an end before the start', () => {
    expect(period({ start: '2024', end: '2020' })).toMatchObject({ to: 20241231 })
  })
})

describe('daysCovered', () => {
  it('cuts a period at the month', () => {
    const e = period({ start: '2024-06-20', end: '2024-07-04' })
    expect(daysCovered(e, 2024, 6)).toEqual([20, 30])
    expect(daysCovered(e, 2024, 7)).toEqual([1, 4])
    expect(daysCovered(e, 2024, 8)).toBeNull()
  })
  it('does not mark months for a period known by its years', () => {
    const e = period({ start: '2003', end: '2009' })
    expect(hasMonth(e)).toBe(false)
    expect(overlaps(e, 20050101, 20051231)).toBe(true)
    expect(daysCovered(e, 2005, 5)).toBeNull()
  })
})

describe('formatEventDates', () => {
  // Ranges have thin spaces around the dash
  const text = (p: Partial<Page>) => formatEventDates(period(p), 'en').replace(/\s/g, ' ')

  it('shows only the known parts', () => {
    expect(text({ start: '1995' })).toBe('1995')
    expect(text({ start: '2011-11', end: '2012-02' })).toBe('Nov 2011 – Feb 2012')
    expect(text({ start: '2024-07-04', end: '2024-07-22' })).toBe('Jul 4 – 22, 2024')
    expect(text({ start: '2023-12-28', end: '2024-01-04' })).toBe('Dec 2023 – Jan 2024')
    expect(text({ start: '2003-10', end: '2009' })).toBe('Oct 2003 – 2009')
  })

  it('leaves out the year under a heading that has it', () => {
    const short = (p: Partial<Page>) => formatEventDates(period(p), 'en', true).replace(/\s/g, ' ')
    expect(short({ start: '2024-07-04', end: '2024-07-22' })).toBe('Jul 4 – 22')
    expect(short({ start: '2024-07' })).toBe('Jul')
    expect(short({ start: '2024' })).toBe('2024')
    expect(short({ start: '2023-12-28', end: '2024-01-04' })).toBe('Dec 2023 – Jan 2024')
    expect(short({ start: '2024-07', end: '2024' })).toBe('Jul 2024 – 2024')
  })

  it('is a chapter if its own dates cover more than a year, unless told otherwise', () => {
    expect(period({ start: '2003', end: '2009' }).chapter).toBe(true)
    expect(period({ start: '1995' }).chapter).toBe(false)
    expect(period({ start: '2003', end: '2009', chapter: false }).chapter).toBe(false)
    expect(period({ start: '2024-07', chapter: true }).chapter).toBe(true)
    const entries: [number, number] = [+new Date(2015, 1, 1), +new Date(2024, 1, 1)]
    expect(toPeriod(page({}), entries)!.chapter).toBe(false)
  })

  it('lasts until today while it is ongoing', () => {
    const now = new Date()
    const today = dayKey(now.getFullYear(), now.getMonth() + 1, now.getDate())
    expect(period({ start: '2019-03', ongoing: true })).toMatchObject({ to: today, ongoing: true })
    expect(period({ start: '2019', end: '2020', ongoing: true }).ongoing).toBe(false)
  })
})
