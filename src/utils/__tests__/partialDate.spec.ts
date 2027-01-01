import { describe, expect, it } from 'vitest'
import { formatPartialDate, parsePartialDate, toPartialDateText } from '../partialDate'

describe('partial dates', () => {
  it.each([
    ['1985-06-12', { year: 1985, month: 6, day: 12 }],
    ['1985-06', { year: 1985, month: 6, day: undefined }],
    ['1985', { year: 1985, month: undefined, day: undefined }],
    ['--06-12', { year: undefined, month: 6, day: 12 }],
    ['--02-29', { year: undefined, month: 2, day: 29 }],
    ['--06', { year: undefined, month: 6, day: undefined }],
  ])('reads and writes %s', (text, parts) => {
    expect(parsePartialDate(text)).toEqual(parts)
    expect(toPartialDateText(parts)).toBe(text)
  })

  it.each(['', '12.6.1985', '1985-13', '1985-02-29', '1985-04-31', '--', '-----06'])(
    'refuses %j',
    (text) => expect(parsePartialDate(text)).toBeNull(),
  )

  it('shows only the known parts', () => {
    expect(formatPartialDate('1985-06-12', 'en-GB')).toBe('12 June 1985')
    expect(formatPartialDate('--06-12', 'de')).toBe('12. Juni')
    expect(formatPartialDate('1985-06', 'de')).toBe('Juni 1985')
    expect(formatPartialDate('1985', 'en')).toBe('1985')
    expect(formatPartialDate('nonsense', 'en')).toBe('')
  })
})
