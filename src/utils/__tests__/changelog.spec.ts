import { describe, expect, it } from 'vitest'
import { CHANGE_TYPES, changelog, mergeChangelog, type Change } from '../changelog'
import { parsePartialDate } from '../partialDate'

const change = (type: Change['type'], en: string): Change => ({ type, en, de: en })

describe('mergeChangelog', () => {
  it('joins files of the same day and puts the newest day first', () => {
    const merged = mergeChangelog([
      { date: '2025-09', changes: [change('new', 'old')] },
      { date: '2026-12-25', changes: [change('fixed', 'a')] },
      { date: '2026-12-26', changes: [change('new', 'b')] },
      { date: '2026-12-25', changes: [change('new', 'c')] },
    ])
    expect(merged.map((p) => p.date)).toEqual(['2026-12-26', '2026-12-25', '2025-09'])
    expect(merged[1].changes.map((c) => c.en)).toEqual(['c', 'a'])
  })
})

// The files are written by hand, and type checking doesn't cover them
describe('src/changelog', () => {
  it('has a readable date, a known type and both languages everywhere', () => {
    expect(changelog.length).toBeGreaterThan(0)
    for (const { date, changes } of changelog) {
      expect(parsePartialDate(date), date).not.toBeNull()
      for (const c of changes) {
        expect(CHANGE_TYPES, `${date}: ${c.en}`).toContain(c.type)
        expect(c.en?.trim(), date).toBeTruthy()
        expect(c.de?.trim(), date).toBeTruthy()
      }
    }
  })
})
