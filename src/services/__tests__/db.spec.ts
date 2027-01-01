import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { GedankenbuchDatabase } from '../db'
import PouchDB from 'pouchdb'
import PouchAdapterMemory from 'pouchdb-adapter-memory'
import type { Entry } from '../../types'

PouchDB.plugin(PouchAdapterMemory)

describe('GedankenbuchDatabase', () => {
  let db: GedankenbuchDatabase

  beforeEach(async () => {
    db = new GedankenbuchDatabase('test_db_' + Date.now())
  })

  afterEach(async () => {
    await db.reset()
  })

  it('returns the revision of added entries so they can be updated right away', async () => {
    const entry = { _id: 'entries/new', timestamp: 1000, content: '' } as unknown as Entry
    entry._rev = await db.addEntry(entry)
    expect(entry._rev).toMatch(/^1-/)

    // Mirrors the entries store: merge the in-memory entry with changes and save
    const updated = await db.updateEntry(entry._id, { ...entry, content: '<p>hello</p>' })
    expect(updated.content).toBe('<p>hello</p>')
    expect(updated._rev).toMatch(/^2-/)
  })

  it('tells written entries from the blank one a new diary starts with', async () => {
    expect(await db.hasWrittenEntries()).toBe(false)
    const blank = { title: '', content: '<p></p>' }
    await db.addEntry({ _id: 'entries/1', timestamp: 1000, ...blank } as unknown as Entry)
    expect(await db.hasWrittenEntries()).toBe(false)
    await db.addEntry({
      _id: 'entries/2',
      timestamp: 2000,
      title: '',
      content: '<p>hello</p>',
    } as unknown as Entry)
    expect(await db.hasWrittenEntries()).toBe(true)
  })

  it('retrieves all tags correctly', async () => {
    await db.addEntry({
      _id: 'entries/1',
      timestamp: 1000,
      tags: ['apple', 'banana'],
      content: 'entry 1',
    } as unknown as Entry)

    await db.addEntry({
      _id: 'entries/2',
      timestamp: 2000,
      tags: ['banana', 'cherry'],
      content: 'entry 2',
    } as unknown as Entry)

    await db.addEntry({
      _id: 'entries/3',
      timestamp: 3000,
      tags: [], // No tags
      content: 'entry 3',
    } as unknown as Entry)

    const tags = await db.getAllTags()
    // The most used first, then the most recent
    expect(tags).toEqual([
      { name: 'banana', count: 2, latest: 2000 },
      { name: 'cherry', count: 1, latest: 2000 },
      { name: 'apple', count: 1, latest: 1000 },
    ])
  })

  it('filters by favorites correctly using index', async () => {
    await db.addEntry({
      _id: 'entries/1',
      timestamp: 1000,
      favorite: true,
      content: 'fav 1',
    } as unknown as Entry)

    await db.addEntry({
      _id: 'entries/2',
      timestamp: 2000,
      favorite: false,
      content: 'not fav',
    } as unknown as Entry)

    await db.addEntry({
      _id: 'entries/3',
      timestamp: 3000,
      favorite: true,
      content: 'fav 2',
    } as unknown as Entry)

    // Test getEntryIndex with favoritesOnly = true
    const result = await db.getEntryIndex(true, false, [])
    expect(result).toHaveLength(2)
    expect(result[0].id).toBe('entries/3') // timestamp 3000
    expect(result[1].id).toBe('entries/1') // timestamp 1000
  })

  describe('PIN record', () => {
    beforeEach(async () => {
      // Destroying the DB while indexes are still being created hangs
      await db.getEntriesWithLocation()
    })

    it('keeps the PIN record in a local-only doc', async () => {
      // _local docs are never replicated and are not counted in doc_count
      const before = (await db.info()).doc_count
      await db.savePinRecord({ v: 2, salt: 'c2FsdA==', iterations: 1, verifier: 'dmVy' })
      expect((await db.info()).doc_count).toBe(before)
      expect(await db.getPinRecord()).toMatchObject({ v: 2, verifier: 'dmVy' })
    })

    it('moves a legacy synced pin doc into local config and deletes it', async () => {
      await db.addEntry({ _id: 'pin', pinHash: 'legacy-hash' } as unknown as Entry)
      expect(await db.getPinRecord()).toEqual({ v: 1, legacyHash: 'legacy-hash' })
      await expect(db.getEntry('pin')).rejects.toMatchObject({ status: 404 })
      // Still there after the synced doc is gone
      expect(await db.getPinRecord()).toEqual({ v: 1, legacyHash: 'legacy-hash' })
    })

    it('writes wrapped secrets together with the record', async () => {
      await db.saveLocalEncryptedMasterKey('old-wrapped')
      await db.savePinRecord(
        { v: 2, salt: 'AA==', iterations: 1, verifier: 'AA==' },
        { localWrappedMasterKey: 'new-wrapped', remoteAuth: null },
      )
      expect(await db.getLocalEncryptedMasterKey()).toBe('new-wrapped')
      await db.clearPinRecord()
      expect(await db.getPinRecord()).toBeNull()
    })
  })
})
