import { describe, it, expect } from 'vitest'
import type { Entry } from '@/types'
import { groupEntries } from '../pageEntryView'

const at = (id: string, ...date: [number, number, number, number]) =>
  ({ _id: id, timestamp: new Date(...date).getTime() }) as Entry

describe('groupEntries', () => {
  // Just after midnight is already the next day
  const entries = [at('a', 2025, 5, 30, 23), at('b', 2025, 6, 1, 0), at('c', 2025, 6, 1, 20)]
  const ids = (by: 'day' | 'month', list = entries) =>
    groupEntries(list, by).map((g) => [g.key, g.entries.map((e) => e._id).join('')])

  it('groups by local day and month', () => {
    expect(ids('day')).toEqual([
      ['2025-06-30', 'a'],
      ['2025-07-01', 'bc'],
    ])
    expect(ids('month')).toEqual([
      ['2025-06', 'a'],
      ['2025-07', 'bc'],
    ])
  })

  it('keeps the order it is given', () => {
    expect(ids('day', [...entries].reverse())).toEqual([
      ['2025-07-01', 'cb'],
      ['2025-06-30', 'a'],
    ])
  })
})
