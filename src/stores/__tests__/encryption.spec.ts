/**
 * End-to-end encryption against the real (in-memory) PouchDB: what is
 * stored, how a second device unlocks, and that nothing is lost.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import db from '@/services/db'
import { migration } from '@/utils/migration'
import { settle } from './settle'
import { useLockStore } from '../lock'
import { useEntriesStore, EncryptionLockedError, entryFingerprint } from '../entries'
import type { Entry } from '@/types'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const PASSPHRASE = 'correct horse battery staple'
const SECRET_WORDS = ['Geheimnis', 'Liebesbrief', 'urlaub-tag', 'beach.jpg', '47.5', 'image/jpeg']

async function rawEntries(): Promise<Entry[]> {
  return Promise.all((await db.listEntryIds()).map((id) => db.getEntry(id)))
}

async function blobBytes(b: Blob | Buffer): Promise<number[]> {
  return Array.from(b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b)
}

describe('end-to-end encryption', () => {
  let lock: ReturnType<typeof useLockStore>
  let entries: ReturnType<typeof useEntriesStore>
  let id: string

  beforeEach(async () => {
    await db.reset()
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
    await lock.setPin('1234')
    expect(await lock.unlock('1234')).toBe(true)

    const entry = await entries.addEntry({
      title: 'Geheimnis',
      content: '<p>Liebesbrief</p>',
      tags: ['urlaub-tag'],
      location: { latitude: 47.5, longitude: 9.7, address: 'Somewhere' },
      timestamp: Date.now(),
    })
    id = entry!._id
    await db.addAttachment(
      id,
      new File([new Uint8Array([9, 8, 7])], 'beach.jpg', { type: 'text/plain' }),
    )
    await entries.addEntry({ title: 'Second', content: 'two', timestamp: Date.now() - 1000 })
  }, 90000)

  afterEach(async () => {
    await settle(entries)
  })

  async function enableAndEncrypt(): Promise<string> {
    const recovery = await lock.enableEncryption(PASSPHRASE)
    const result = await entries.encryptAllEntries()
    expect(result.failed).toEqual([])
    expect(result.processed).toBe(2)
    return recovery
  }

  it('stops encrypting when the diary is locked, and can go on later', async () => {
    await lock.setPin('1234', { lock: false })
    await lock.enableEncryption(PASSPHRASE)
    const run = entries.encryptAllEntries((done) => {
      expect(migration.value).toMatchObject({ kind: 'encrypting', done })
      if (done === 1) lock.lock()
    })
    await expect(run).rejects.toThrow(EncryptionLockedError)
    expect(migration.value).toBeNull()
    expect(entries.entries).toEqual([])

    await lock.unlock('1234')
    expect(await entries.countUnencryptedEntries()).toBe(1)
    expect(await entries.encryptAllEntries()).toEqual({ processed: 1, failed: [] })
    expect(await entries.countUnencryptedEntries()).toBe(0)
  })

  it('never looks locked while encryption is being turned on', async () => {
    const seen: boolean[] = []
    lock.$subscribe(() => seen.push(lock.encryptionEnabled && !lock.keyring), { flush: 'sync' })
    await lock.enableEncryption(PASSPHRASE)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen).not.toContain(true)
  }, 30000)

  it('keeps no names of tags in the list of tagged entries', async () => {
    expect(JSON.stringify(await db.listTaggedEntries())).toContain('urlaub-tag')
    await enableAndEncrypt()
    const tagged = await db.listTaggedEntries()
    expect(tagged.map((e) => e.id)).toEqual([id])
    expect(JSON.stringify(tagged)).not.toContain('urlaub-tag')
  }, 90000)

  /** Simulates a fresh device that has synced the data but not unlocked it. */
  async function asNewDevice() {
    await settle(entries)
    await db.clearLocalEncryptedMasterKey()
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
    expect(await lock.unlock('1234')).toBe(true)
    expect(lock.encryptionEnabled).toBe(true)
    expect(lock.keyring).toBeNull()
  }

  it('gives the raw data of an entry as stored and decrypted', async () => {
    const plain = await entries.getRawEntry(id)
    expect(plain.readable).toEqual(plain.stored)
    await enableAndEncrypt()
    const { stored, readable } = await entries.getRawEntry(id)
    for (const word of SECRET_WORDS) expect(JSON.stringify(stored)).not.toContain(word)
    expect(readable).toMatchObject({ title: 'Geheimnis', tags: ['urlaub-tag'], _rev: stored._rev })
    expect(Object.keys(readable!._attachments!)).toEqual(['beach.jpg'])
    await asNewDevice()
    const locked = await entries.getRawEntry(id)
    expect(locked.readable).toBeNull()
    expect(locked.stored.encryptedData).toBeTruthy()
  }, 90000)

  it('stores no readable content, tags or attachment names', async () => {
    await enableAndEncrypt()
    const docs = await rawEntries()
    const json = JSON.stringify(docs)
    for (const word of SECRET_WORDS) expect(json).not.toContain(word)
    const doc = docs.find((d) => d._id === id)!
    expect(doc.isEncrypted).toBe(true)
    expect(doc.title).toBe('')
    const [stored] = Object.entries(doc._attachments!)
    expect(stored[0].startsWith('e2:')).toBe(true)
    expect(stored[1].content_type).toBe('application/octet-stream')
    const rawBytes = await blobBytes(await db.getAttachment(id, stored[0]))
    expect(rawBytes).not.toEqual([9, 8, 7])
    expect(await entries.countUnencryptedEntries()).toBe(0)
    // The synced settings doc holds only wrapped keys
    const settingsJson = JSON.stringify(await db.getGlobalEncryptionSettings())
    expect(settingsJson).not.toContain(PASSPHRASE)
  }, 90000)

  it('reads everything back while unlocked, including tags and attachments', async () => {
    await enableAndEncrypt()
    const entry = entries.entries.find((e) => e._id === id)!
    expect(entry.title).toBe('Geheimnis')
    expect(entry.content).toBe('<p>Liebesbrief</p>')
    expect(entry.location?.latitude).toBe(47.5)
    expect(Object.keys(entry._attachments!)).toEqual(['beach.jpg'])
    expect(await blobBytes(await entries.getEntryImage(id, 'beach.jpg'))).toEqual([9, 8, 7])

    await entries.loadAllTags()
    expect(entries.allTags).toEqual(['urlaub-tag'])
    entries.setTagFilter(['urlaub-tag'])
    await vi.waitFor(() => expect(entries.entryIndex.map((e) => e.id)).toEqual([id]))
  }, 90000)

  it('hides the names of pictures in how they are shown', async () => {
    await enableAndEncrypt()
    await entries.setPhotoView(id, 'beach.jpg', { main: true })
    await entries.setPhotoView(id, 'beach.jpg', { focus: { x: 0.2, y: 0.8 } })
    expect(JSON.stringify(await rawEntries())).not.toContain('beach')
    const { view } = await entries.readFullEntry(id)
    expect(view.photoView).toEqual({ main: 'beach.jpg', focus: { 'beach.jpg': { x: 0.2, y: 0.8 } } })
    expect(view.title).toBe('Geheimnis')
  }, 90000)

  it('keeps titles of files secret, and drops them with the file', async () => {
    await enableAndEncrypt()
    await entries.setAttachmentTitle(id, 'beach.jpg', '  Abend am\nStrand ')
    expect(JSON.stringify(await rawEntries())).not.toMatch(/Strand|beach/)
    const { view } = await entries.readFullEntry(id)
    expect(view.attachmentTitles).toEqual({ 'beach.jpg': 'Abend am Strand' })
    expect(view.title).toBe('Geheimnis')

    await entries.setAttachmentTitle(id, 'gone.jpg', 'Nothing')
    await entries.deleteEntryAttachment(id, 'beach.jpg')
    const after = (await entries.readFullEntry(id)).view
    expect(after.attachmentTitles).toBeUndefined()
    expect(after._attachments ?? {}).toEqual({})
    expect(after.title).toBe('Geheimnis')
  }, 90000)

  it('encrypts edits and new attachments', async () => {
    await enableAndEncrypt()
    await entries.updateEntry(id, { title: 'Neuer Titel', tags: ['zweiter-tag'] })
    await entries.uploadEntryAudio(
      id,
      new File([new Uint8Array([1, 2])], 'voice.webm', { type: 'audio/webm' }),
    )
    const doc = await db.getEntry(id)
    const json = JSON.stringify(doc)
    expect(json).not.toContain('Neuer Titel')
    expect(json).not.toContain('zweiter-tag')
    expect(json).not.toContain('voice')
    const view = entries.entries.find((e) => e._id === id)!
    expect(view.title).toBe('Neuer Titel')
    expect(Object.keys(view._attachments!).sort()).toEqual(['beach.jpg', 'voice.webm'])
    expect(await blobBytes(await entries.getEntryImage(id, 'voice.webm'))).toEqual([1, 2])

    await entries.deleteEntryAttachment(id, 'beach.jpg')
    expect(Object.keys((await db.getEntry(id))._attachments!)).toHaveLength(1)
  }, 90000)

  it('keeps the keys across a PIN lock and a PIN change', async () => {
    await enableAndEncrypt()
    lock.lock()
    expect(lock.keyring).toBeNull()
    expect(await lock.unlock('1234')).toBe(true)
    expect(lock.keyring).not.toBeNull()

    await lock.setPin('5678')
    expect(await lock.unlock('5678')).toBe(true)
    expect(lock.keyring).not.toBeNull()
    expect(entries.entries.find((e) => e._id === id)!.title).toBe('Geheimnis')
  }, 90000)

  it('keeps a new device read-only until it is unlocked, without losing data', async () => {
    const recovery = await enableAndEncrypt()
    const before = await db.getEntry(id)
    await asNewDevice()

    await expect(entries.updateEntry(id, { title: 'overwrite' })).rejects.toBeInstanceOf(
      EncryptionLockedError,
    )
    await expect(entries.addEntry({ title: 'plain', content: 'x' })).rejects.toBeInstanceOf(
      EncryptionLockedError,
    )
    expect((await db.getEntry(id)).encryptedData).toBe(before.encryptedData)
    expect(await db.listEntryIds()).toHaveLength(2)

    expect(await lock.unlockEncryption('wrong passphrase')).toBe(false)
    expect(await lock.unlockEncryption(recovery.toLowerCase().replace(/-/g, ' '))).toBe(true)
    expect(entries.entries.find((e) => e._id === id)!.title).toBe('Geheimnis')

    // The device keeps its own copy, so the next PIN unlock is enough
    lock.lock()
    expect(await lock.unlock('1234')).toBe(true)
    expect(lock.keyring).not.toBeNull()
  }, 90000)

  it('unlocks with a changed passphrase and refuses the old one and old recovery key', async () => {
    const recovery = await enableAndEncrypt()
    await lock.changePassphrase('a brand new passphrase')
    const newRecovery = await lock.regenerateRecoveryKey()
    await asNewDevice()
    expect(await lock.unlockEncryption(PASSPHRASE)).toBe(false)
    expect(await lock.unlockEncryption(recovery)).toBe(false)
    expect(await lock.unlockEncryption(newRecovery)).toBe(true)
    await asNewDevice()
    expect(await lock.unlockEncryption('a brand new passphrase')).toBe(true)
  }, 60000)

  it('never saves over an entry it cannot decrypt', async () => {
    await enableAndEncrypt()
    const doc = await db.getEntry(id)
    const damaged = doc.encryptedData!.slice(0, -4) + 'AAAA'
    await db.updateEntry(id, { encryptedData: damaged })
    entries.entries = entries.entries.filter((e) => e._id !== id)
    await expect(entries.updateEntry(id, { favorite: true, title: 'x' })).rejects.toThrow()
    expect((await db.getEntry(id)).encryptedData).toBe(damaged)
  }, 90000)

  // Tagging entries on a collection and then reading them in the timeline:
  // the changes finish syncing while the timeline is loading
  it('keeps showing the entries with a tag when they sync meanwhile', async () => {
    await enableAndEncrypt()
    const ids = (await rawEntries()).map((d) => d._id)
    await entries.setTagOnEntries(ids, 'Norwegen', true)
    const docs = await rawEntries()

    entries.filterTags = ['Norwegen']
    entries.resetIndexState()
    await entries.loadEntries()
    expect(entries.entries).toHaveLength(2)
    await entries.sync({ direction: 'push', change: { docs } })
    await vi.waitFor(() => expect(entries.indexFullyLoaded).toBe(true), 5000)

    expect(entries.entryIndex).toHaveLength(2)
    expect(entries.entries.map((e) => e._id).sort()).toEqual([...ids].sort())
  }, 90000)

  it('encrypts older entries with missing fields without reporting failures', async () => {
    const legacy: Record<string, object> = {
      noTitle: { content: 'nur Text' },
      noContent: { title: 'nur Titel' },
      nullTitle: { title: null, content: 'x' },
      emptyTag: { title: 't', content: 'c', tags: ['', 'tag'] },
      noTags: { title: 't', content: 'c' },
    }
    let ts = 1
    for (const [key, fields] of Object.entries(legacy)) {
      await db.addEntry({
        _id: `entries/old-${key}`,
        date: '',
        timestamp: ts++,
        wordCount: 1,
        ...fields,
      } as never)
    }
    await lock.enableEncryption(PASSPHRASE)
    const result = await entries.encryptAllEntries()
    expect(result.failed).toEqual([])
    expect(result.processed).toBe(7)
    expect(await entries.countUnencryptedEntries()).toBe(0)

    const back = await entries.decryptAllEntries()
    expect(back.failed).toEqual([])
    const noTitle = await db.getEntry('entries/old-noTitle')
    expect(noTitle.title).toBe('')
    expect(noTitle.content).toBe('nur Text')
    expect((await db.getEntry('entries/old-emptyTag')).tags).toEqual(['tag'])
  }, 30000)

  it('encrypts what an import from Journey kept, also on entries encrypted before', async () => {
    const journeyEntry = { mood: 5, date_journal: 1376231400000, weather: { place: 'Teststadt' } }
    await db.addEntry({
      _id: 'entries/journey',
      date: '2013-08-11T14:30:00.000Z',
      timestamp: 1376231400000,
      timezone: 'Europe/Berlin',
      title: '',
      content: 'Testeintrag',
      wordCount: 1,
      journeyEntry,
    } as never)
    await lock.enableEncryption(PASSPHRASE)
    expect((await entries.encryptAllEntries()).failed).toEqual([])
    const sealed = await db.getEntry('entries/journey')
    expect(JSON.stringify(sealed)).not.toContain('Teststadt')
    expect(sealed.journeyEntry).toBeUndefined()
    expect(sealed.timezone).toBe('Europe/Berlin')
    expect((await entries.readFullEntry('entries/journey')).view.journeyEntry).toEqual(journeyEntry)

    // As earlier versions of the app left it
    await db.replaceEntryDoc({ ...sealed, encryptedJourney: undefined, journeyEntry })
    expect(await entries.countUnencryptedEntries()).toBe(1)
    expect(await entries.encryptAllEntries()).toEqual({ processed: 1, failed: [] })
    expect(JSON.stringify(await db.getEntry('entries/journey'))).not.toContain('Teststadt')

    await entries.updateEntry('entries/journey', { title: 'Tour' })
    expect((await entries.decryptAllEntries()).failed).toEqual([])
    const plain = await db.getEntry('entries/journey')
    expect([plain.title, plain.journeyEntry]).toEqual(['Tour', journeyEntry])
  }, 30000)

  it('compares entries in their normalized form', () => {
    const plain = {
      _id: 'entries/x',
      title: undefined,
      content: 'c',
      tags: ['', 'a'],
    } as unknown as Entry
    const sealedBack = {
      _id: 'entries/x',
      title: '',
      content: 'c',
      tags: ['a'],
    } as unknown as Entry
    expect(entryFingerprint(plain)).toBe(entryFingerprint(sealedBack))
    expect(entryFingerprint({ ...sealedBack, content: 'd' })).not.toBe(entryFingerprint(sealedBack))
    expect(
      entryFingerprint({
        ...sealedBack,
        _attachments: { 'a.jpg': { content_type: 'image/jpeg' } },
      } as never),
    ).not.toBe(entryFingerprint(sealedBack))
  })

  it('turns off cleanly and restores plain entries and attachments', async () => {
    await enableAndEncrypt()
    const result = await entries.decryptAllEntries()
    expect(result.failed).toEqual([])
    await lock.disableEncryption()
    expect(await db.getGlobalEncryptionSettings()).toBeNull()

    const doc = await db.getEntry(id)
    expect(doc.isEncrypted).toBeUndefined()
    expect(doc.encryptedData).toBeUndefined()
    expect(doc.title).toBe('Geheimnis')
    expect(doc.tags).toEqual(['urlaub-tag'])
    expect(Object.keys(doc._attachments!)).toEqual(['beach.jpg'])
    expect(doc._attachments!['beach.jpg'].content_type).toBe('text/plain')
    expect(await blobBytes(await db.getAttachment(id, 'beach.jpg'))).toEqual([9, 8, 7])

    // Saving works again without keys
    await entries.updateEntry(id, { title: 'plain again' })
    expect((await db.getEntry(id)).title).toBe('plain again')
  }, 90000)

  describe('when encryption is turned off elsewhere', () => {
    beforeEach(async () => {
      await enableAndEncrypt()
      await db.clearGlobalEncryptionSettings()
      await lock.refreshEncryptionSettings()
    }, 90000)

    it('asks first: keeps the keys and writes nothing until there is an answer', async () => {
      expect(lock.encryptionOffElsewhere).toBe(true)
      expect(lock.encryptionEnabled).toBe(true)
      expect(await db.getLocalEncryptedMasterKey()).toBeDefined()
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const count = (await db.listEntryIds()).length
      await expect(entries.addEntry({ title: 'leak', timestamp: Date.now() })).rejects.toThrow(
        EncryptionLockedError,
      )
      expect(await db.listEntryIds()).toHaveLength(count)
    }, 90000)

    it('still asks after a restart', async () => {
      setActivePinia(createPinia())
      const restarted = useLockStore()
      await restarted.load()
      expect(await restarted.unlock('1234')).toBe(true)
      expect(restarted.encryptionOffElsewhere).toBe(true)
      expect(restarted.keyring).not.toBeNull()
    }, 90000)

    it('goes on encrypting with the same keys if the user keeps it on', async () => {
      const keyId = lock.keyring!.keyId
      await lock.keepEncryption()
      expect(lock.encryptionOffElsewhere).toBe(false)
      expect((await db.getGlobalEncryptionSettings())?.keyId).toBe(keyId)
      await entries.addEntry({ title: 'Geheimnis 2', timestamp: Date.now() })
      expect(JSON.stringify(await rawEntries())).not.toContain('Geheimnis')
    }, 90000)

    it('drops this device keys if the user agrees', async () => {
      await lock.disableEncryption()
      expect(lock.encryptionOffElsewhere).toBe(false)
      expect(lock.encryptionEnabled).toBe(false)
      expect(lock.keyring).toBeNull()
      expect(await db.getLocalEncryptedMasterKey()).toBeUndefined()
      await lock.load()
      expect(lock.encryptionEnabled).toBe(false)
    }, 90000)
  })
})
