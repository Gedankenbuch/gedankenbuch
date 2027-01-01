import { describe, it, expect } from 'vitest'
import db, { compareDocLists } from '../db'

describe('sync check', () => {
  it('finds no differences once sync has finished, and ignores index docs', async () => {
    await db.reset()
    await db.addEntry({
      _id: 'entries/a',
      date: '',
      timestamp: 1,
      title: 'a',
      content: '',
      wordCount: 0,
    })
    const statuses: string[] = []
    db.startSync(`sync-check-remote-${Date.now()}`, '', '', (s) => statuses.push(s))
    await expect.poll(() => statuses.includes('paused'), { timeout: 10000 }).toBe(true)

    const result = await db.compareWithRemote()
    expect(result).toMatchObject({ onlyLocal: [], differentRev: [], onlyRemote: [] })
    expect(result.local).toBe(result.remote)
    expect(await db.countDesignDocs('local')).toBeGreaterThan(0)
    expect(await db.countLocalDocs()).toBe(result.local)
    db.stopSync()
  }, 30000)

  it('reports missing, changed and server-only documents', () => {
    const result = compareDocLists(
      [
        { id: '_design/idx', rev: '1-a' },
        { id: 'entries/a', rev: '2-x' },
        { id: 'entries/b', rev: '1-b' },
        { id: 'entries/c', rev: '1-c' },
      ],
      [
        { id: 'entries/a', rev: '1-a' },
        { id: 'entries/c', rev: '1-c' },
        { id: 'entries/d', rev: '1-d' },
      ],
    )
    expect(result).toEqual({
      local: 3,
      remote: 3,
      onlyLocal: ['entries/b'],
      differentRev: ['entries/a'],
      onlyRemote: ['entries/d'],
    })
  })
})
