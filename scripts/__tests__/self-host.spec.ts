import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { markSelfHosted, toCaddyHeaders } from '../self-host.mjs'

describe('headers for self-hosting', () => {
  it('takes over every header of the live site', () => {
    const source = readFileSync('public/_headers', 'utf8')
    const caddy = toCaddyHeaders(source)
    const names = [...source.matchAll(/^\s+([\w-]+):/gm)].map((m) => m[1])
    expect(names).toContain('Content-Security-Policy')
    for (const name of names) expect(caddy).toContain(`\t${name} "`)
  })

  it('refuses rules it would lose', () => {
    expect(() => toCaddyHeaders('/*\n  A: b\n/assets/*\n  C: d\n')).toThrow()
    expect(() => toCaddyHeaders('/assets/*\n  C: d\n')).toThrow()
  })
})

it('marks the page of a self-hosted copy', () => {
  const page = new DOMParser().parseFromString(
    markSelfHosted(readFileSync('index.html', 'utf8')),
    'text/html',
  )
  expect(page.head.querySelector('meta[name="self-hosted"]')).not.toBeNull()
})
