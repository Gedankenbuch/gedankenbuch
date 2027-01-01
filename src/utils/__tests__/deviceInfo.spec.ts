import { describe, it, expect } from 'vitest'
import { parseUserAgent } from '../deviceInfo'
import { timeAgo } from '../timeAgo'

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'

describe('parseUserAgent', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 0, 'Chrome', 'Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', 0, 'Edge', 'Windows'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 0, 'Firefox', 'Linux'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 5, 'Safari', 'iPhone'],
    [`${MAC} Version/18.0 Safari/605.1.15`, 0, 'Safari', 'Mac'],
    [`${MAC} Version/18.0 Safari/605.1.15`, 5, 'Safari', 'iPad'],
    ['something else', 0, '', ''],
  ])('%s', (userAgent, touch, browser, os) => {
    expect(parseUserAgent(userAgent, touch)).toEqual({ browser, os })
  })
})

describe('timeAgo', () => {
  const now = new Date(2026, 11, 26, 12).getTime()
  const hours = (n: number) => now - n * 60 * 60 * 1000

  it('gets coarser with time', () => {
    expect(timeAgo(hours(0.9), now, 'en')).toBeNull()
    expect(timeAgo(hours(3.5), now, 'en')).toBe('3 hours ago')
    expect(timeAgo(hours(50), now, 'de')).toBe('vor 2 Tagen')
    expect(timeAgo(hours(24 * 40), now, 'en')).toBe('Nov 16, 2026')
  })
})
