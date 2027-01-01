import { afterEach, describe, expect, it, vi } from 'vitest'
import { changesSince, parseRelease, readRelease } from '../release'
import type { ChangelogPart } from '../changelog'

const change = (en: string) => ({ type: 'new' as const, en, de: en })

describe('release', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads a version without changes, as older servers have it', () => {
    expect(parseRelease({ version: '2026.12.26.1436' })).toEqual({
      version: '2026.12.26.1436',
      changelog: [],
    })
  })

  it('leaves out what it cannot show', () => {
    const release = parseRelease({
      version: 'v',
      changelog: [
        null,
        { date: '2026-12-31', changes: [{ type: 'later', en: 'a', de: 'a' }, change('b')] },
      ],
    })
    expect(release?.changelog).toEqual([{ date: '2026-12-31', changes: [change('b')] }])
    expect(parseRelease('text')).toBeNull()
    expect(parseRelease(null)).toBeNull()
  })

  it('takes the start page or no connection for no answer', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html>'))
    expect(await readRelease('/version.json')).toBeNull()
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError()))
    expect(await readRelease('/version.json')).toBeNull()
  })

  it('finds the changes this version lacks, also on a day it knows', () => {
    const own: ChangelogPart[] = [{ date: '2026-12-30', changes: [change('a')] }]
    const newer: ChangelogPart[] = [
      { date: '2026-12-29', changes: [] },
      { date: '2026-12-30', changes: [change('a')] },
      { date: '2026-12-30', changes: [change('b')] },
      { date: '2026-12-31', changes: [change('c')] },
    ]
    expect(changesSince(newer, own)).toEqual([
      { date: '2026-12-31', changes: [change('c')] },
      { date: '2026-12-30', changes: [change('b')] },
    ])
  })
})
