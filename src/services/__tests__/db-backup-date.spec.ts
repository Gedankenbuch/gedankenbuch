import { describe, it, expect, beforeEach } from 'vitest'
import db from '../db'

describe('last backup date', () => {
  beforeEach(() => db.reset(), 90000)

  it('is empty at first, keeps the latest date and is no entry', async () => {
    expect(await db.getLastBackupAt()).toBeNull()
    await db.saveLastBackupAt(1000)
    await db.saveLastBackupAt(2000)
    expect(await db.getLastBackupAt()).toBe(2000)
    expect(await db.listEntryIds()).toEqual([])
    expect(await db.hasWrittenEntries()).toBe(false)
  })
})
