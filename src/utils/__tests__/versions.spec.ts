import { describe, expect, it } from 'vitest'
import { isNewerVersion } from '../versions'

describe('isNewerVersion', () => {
  it('compares the times, not the commits', () => {
    expect(isNewerVersion('2027.01.02.0900 (aaa)', '2026.12.29.2359 (fff)')).toBe(true)
    expect(isNewerVersion('2026.12.29.0901 (aaa)', '2026.12.29.0901 (bbb)')).toBe(false)
    expect(isNewerVersion('2026.12.28.0901 (fff)', '2026.12.29.0901 (aaa)')).toBe(false)
  })

  it('is never true without a time', () => {
    expect(isNewerVersion('2027.01.02.0900 (aaa)', 'dev')).toBe(false)
    expect(isNewerVersion('dev', '2026.12.29.0901 (aaa)')).toBe(false)
    expect(isNewerVersion('<!doctype html>', '2026.12.29.0901 (aaa)')).toBe(false)
  })
})
