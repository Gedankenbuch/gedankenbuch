import { describe, expect, it } from 'vitest'
import { timeLocale } from '../timeFormat'

describe('timeLocale', () => {
  const afternoon = new Date(2026, 0, 1, 15, 5)
  const midnight = new Date(2026, 0, 1, 0, 5)
  const parts = { hour: '2-digit', minute: '2-digit' } as const

  it('follows the language by default', () => {
    expect(afternoon.toLocaleTimeString(timeLocale('en', 'auto'), parts)).toMatch(/^03:05\sPM$/)
    expect(afternoon.toLocaleTimeString(timeLocale('de', 'auto'), parts)).toBe('15:05')
  })

  it('shows 24 hours in English, with midnight as 00', () => {
    const locale = timeLocale('en', '24h')
    expect(afternoon.toLocaleTimeString(locale, parts)).toBe('15:05')
    expect(midnight.toLocaleTimeString(locale, parts)).toBe('00:05')
    expect(afternoon.toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })).toMatch(
      /^January 1, 2026.* 15:05$/,
    )
    expect(afternoon.toLocaleString(locale)).toMatch(/15:05:00$/)
  })

  it('shows 12 hours in German', () => {
    const locale = timeLocale('de', '12h')
    expect(afternoon.toLocaleTimeString(locale, parts)).toMatch(/^0?3:05\sPM$/)
    expect(midnight.toLocaleTimeString(locale, parts)).toMatch(/^12:05\sAM$/)
  })
})
