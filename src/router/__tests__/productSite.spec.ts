import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { leaveFor } from '../productSite'

const URL = 'https://www.gedankenbuch.app/'

function at(origin: string, onLine = true) {
  const replace = vi.fn()
  vi.stubGlobal('location', { origin, replace })
  vi.stubGlobal('navigator', { onLine })
  return replace
}

describe('leaveFor', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('leads away from the official address', () => {
    const replace = at('https://gedankenbuch.app')
    expect(leaveFor(URL)).toBe(true)
    expect(replace).toHaveBeenCalledWith(URL)
  })

  it.each([
    ['https://diary.example.com', true],
    ['https://memoir-frontend.pages.dev', true],
    ['http://localhost:5174', true],
    ['https://gedankenbuch.app', false],
  ])('stays at %s (connected: %s)', (origin, onLine) => {
    const replace = at(origin, onLine)
    expect(leaveFor(URL)).toBe(false)
    expect(replace).not.toHaveBeenCalled()
  })
})

it('keeps the redirects of the server out of self-hosted copies', () => {
  expect(readFileSync('scripts/self-host.mjs', 'utf8')).toContain("'--exclude=./_redirects'")
})
