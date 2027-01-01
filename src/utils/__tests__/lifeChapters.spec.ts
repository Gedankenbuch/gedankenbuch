import { describe, expect, it } from 'vitest'
import type { Page } from '@/types/page'
import { chapterBars, chapterLanes } from '../lifeChapters'
import { toPeriod } from '../lifeEvents'

const chapter = (id: string, start: string, end?: string) =>
  toPeriod({
    _id: id,
    kind: 'other',
    title: id,
    content: '',
    start,
    end,
    ongoing: !end,
    chapter: true,
  } as Page)!

describe('life chapters', () => {
  it('puts chapters that share a year side by side and reuses free lanes', () => {
    const lanes = chapterLanes([
      chapter('now', '2019'),
      chapter('job', '2010', '2018'),
      chapter('love', '2012', '2019'),
      chapter('school', '1990', '2009'),
    ])
    expect(Object.fromEntries(lanes)).toEqual({ school: 0, job: 0, love: 1, now: 0 })
  })

  it('leaves out what finds no lane', () => {
    const lanes = chapterLanes(
      [chapter('a', '2000'), chapter('b', '2001'), chapter('c', '2002')],
      2,
    )
    expect([...lanes.keys()]).toEqual(['a', 'b'])
  })

  it('cuts bars at the ends of a decade', () => {
    const events = [chapter('job', '2008', '2015'), chapter('now', '2019')]
    const ends = (first: number, last: number) =>
      chapterBars(events, chapterLanes(events), first, last).map((b) => [
        b.chapter.id,
        b.top,
        b.bottom,
      ])
    expect(ends(2020, 2029)).toEqual([['now', null, null]])
    expect(ends(2010, 2019)).toEqual([
      ['job', 2015, null],
      ['now', null, 2019],
    ])
    expect(ends(2000, 2009)).toEqual([['job', null, 2008]])
  })
})
