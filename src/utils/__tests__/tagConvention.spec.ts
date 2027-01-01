import { describe, expect, it } from 'vitest'
import type { Page } from '@/types/page'
import {
  destinationOf,
  isDuringJourney,
  journeyTag,
  placeOf,
  tagAdjustment,
} from '../tagConvention'

const page = (body: Partial<Page>): Page => ({
  _id: 'pages/1',
  kind: 'journey',
  title: '',
  content: '',
  ...body,
})
const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
const span: [number, number] = [noon(2022, 9, 14), noon(2022, 9, 28)]
const free = () => false

describe('tags of journeys', () => {
  it.each([
    ['Albanien', 'Albanien'],
    ['Albanien 2022', 'Albanien'],
    ['Albanien 2022-09', 'Albanien'],
    ['Albanien 2022-09 (2)', 'Albanien'],
    ['Albanien, September 2022', 'Albanien'],
    ['2022 Rom & Neapel', 'Rom & Neapel'],
    ['albanien2022', 'albanien'],
    ['Mailand 05/2019', 'Mailand'],
    ['Mai 2019', ''],
    ['New York', 'New York'],
  ])('reads the destination in "%s"', (name, destination) => {
    expect(destinationOf(name)).toBe(destination)
  })

  it('are the destination with year and month', () => {
    expect(journeyTag('Albanien 2022', 2022, 9)).toBe('Albanien 2022-09')
    expect(journeyTag(' Albanien ', undefined, undefined)).toBe('Albanien')
  })

  it('are suggested from the tag and the first entry, or its own dates', () => {
    const albania = page({ title: 'Albanien', tag: 'albanien' })
    expect(tagAdjustment(albania, span, free)).toEqual({ tag: 'albanien 2022-09' })
    expect(tagAdjustment({ ...albania, start: '2022-08-30' }, span, free)?.tag).toBe(
      'albanien 2022-08',
    )
    expect(tagAdjustment(albania, undefined, free)).toBeNull()
    expect(tagAdjustment(albania, span, (tag) => tag === 'albanien 2022-09')?.tag).toBe(
      'albanien 2022-09 (2)',
    )
  })

  it('take the place from the entries, not from the title', () => {
    const trip = page({ title: 'Getting back to diving', tag: 'tauchen' })
    const addresses = ['Dahab, Südsinai, Ägypten', 'Riff 7, 46617, Ägypten', 'Wien, Österreich']
    expect(tagAdjustment(trip, span, free, addresses)?.tag).toBe('Ägypten 2022-09')
    expect(tagAdjustment({ ...trip, tag: 'dahab' }, span, free, addresses)?.tag).toBe(
      'Dahab 2022-09',
    )
    expect(tagAdjustment(trip, span, free)?.tag).toBe('tauchen 2022-09')
  })

  it('are suggested before there are entries, if the period is known', () => {
    const trip = page({ title: 'Off the map', tag: 'Albanien', start: '2022-09' })
    expect(tagAdjustment(trip, undefined, free)).toEqual({ tag: 'Albanien 2022-09' })
  })

  it('know no place if the entries are spread out or have none', () => {
    expect(placeOf('x', ['Rom, Italien', 'Wien, Österreich'])).toBeUndefined()
    expect(placeOf('x', ['12.345000, 45.678000', 'Berat'])).toBeUndefined()
  })

  it('are left alone when they have a date or were kept', () => {
    for (const tag of ['Albanien 2022-09', 'Tirana 2022-10 (2)', 'Egypt 2026', '2022 Rom']) {
      expect(tagAdjustment(page({ title: 'Something else', tag }), span, free)).toBeNull()
    }
    const kept = page({ title: 'Albanien', tag: 'alb', tagKept: 'alb' })
    expect(tagAdjustment(kept, span, free)).toBeNull()
    expect(tagAdjustment(page({ kind: 'other', title: 'Job', tag: 'job' }), span, free)).toBeNull()
  })
})

describe('tags of people', () => {
  const person = (title: string, tag: string, more: Partial<Page> = {}) =>
    tagAdjustment(page({ kind: 'person', title, tag, ...more }), undefined, free)

  it('are their full names', () => {
    expect(person('Dad', 'Hans Meier')).toBeNull()
    expect(person('Dad', 'Dad')).toEqual({ tag: 'Dad', title: 'Dad' })
    expect(person('Me', 'me', { self: true })).toBeNull()
  })

  it('swap with the name if the page has the full one', () => {
    expect(person('Hans Meier', 'Dad')).toEqual({ tag: 'Hans Meier', title: 'Dad' })
    expect(person('Anna Berg', 'anna')).toEqual({ tag: 'Anna Berg', title: 'Anna Berg' })
  })
})

describe('the time of a journey', () => {
  const trip = page({ tag: 'Albanien 2022-09' })

  it('includes a few days around it', () => {
    expect(isDuringJourney(trip, span, noon(2022, 9, 30))).toBe(true)
    expect(isDuringJourney(trip, span, noon(2022, 9, 12))).toBe(true)
    expect(isDuringJourney(trip, span, noon(2022, 10, 3))).toBe(false)
    expect(isDuringJourney(trip, span, noon(2025, 9, 20))).toBe(false)
  })

  it('is told by the tag, or not known', () => {
    expect(isDuringJourney(trip, undefined, noon(2022, 9, 1))).toBe(true)
    expect(isDuringJourney(trip, undefined, noon(2023, 9, 1))).toBe(false)
    expect(isDuringJourney(page({ tag: 'Rom' }), undefined, noon(2023, 9, 1))).toBe(true)
  })
})
