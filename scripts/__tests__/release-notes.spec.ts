import { expect, it } from 'vitest'
import { releaseNotes } from '../release-notes.mjs'

const change = (type: string, en: string) => ({ type, en, de: '' })
const old = { version: '1', changelog: [{ date: '2026-12-30', changes: [change('new', 'A')] }] }
const next = {
  version: '2',
  changelog: [
    { date: '2026-12-30', changes: [change('new', 'A'), change('fixed', 'B')] },
    { date: '2026-12-31', changes: [change('new', 'C')] },
  ],
}

it('lists only what the release before did not have', () => {
  const notes = releaseNotes(next, old)
  expect(notes).toMatch(/^## New\n\n- C\n\n## Fixed\n\n- B\n\n/)
  expect(notes).not.toContain('- A')
})

it('introduces the diary in the first release, and lists no changes', () => {
  const notes = releaseNotes(next, undefined)
  expect(notes).toMatch(/^This is the first public release/)
  expect(notes).not.toContain('## New')
  expect(releaseNotes(next, old)).not.toContain('first public release')
})
