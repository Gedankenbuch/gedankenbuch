/** A device that starts to sync a diary which is already encrypted on the server. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import PouchDB from 'pouchdb'
import type { useLockStore as UseLockStore } from '../lock'
import type { useEntriesStore as UseEntriesStore } from '../entries'
import type { useConfigStore as UseConfigStore } from '../config'
import {
  ENCRYPTION_SETTINGS_ID,
  createPassphraseSlot,
  generateKeyring,
  type EncryptionSettings,
  type Keyring,
} from '@/services/e2e'
import { sealEntry } from '@/services/entryCrypto'
import type { Entry } from '@/types'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({ isPasskeySupported: vi.fn().mockResolvedValue(false) }))

const PASSPHRASE = 'correct horse battery staple'
// More than sync fetches at once
const ENTRIES = 120

let count = 0
let serverName: string
let server: PouchDB.Database
let keyring: Keyring
let settings: EncryptionSettings
let db: (typeof import('@/services/db'))['default']
let useEntriesStore: typeof UseEntriesStore
let config: ReturnType<typeof UseConfigStore>
let lock: ReturnType<typeof UseLockStore>
const statuses: [string, string | undefined][] = []

const sync = () => db.startSync(serverName, '', '', (s, e) => statuses.push([s, e]))
const status = (name: string) =>
  expect.poll(() => statuses.map(([s]) => s), { timeout: 20000 }).toContain(name)
const serverKeyId = async () =>
  (await server.get<EncryptionSettings>(ENCRYPTION_SETTINGS_ID, { conflicts: true })) as {
    keyId: string
    _conflicts?: string[]
  }

async function sealed(n: number): Promise<Entry> {
  const entry = { _id: `entries/${n}`, date: '', timestamp: n + 1, title: `t${n}`, content: 'x' }
  return sealEntry(keyring, entry as Entry)
}

describe('first sync with an encrypted diary', () => {
  beforeEach(async () => {
    // reset() drops what listens to sync, so load it all anew afterwards
    await (await import('@/services/db')).default.reset()
    vi.resetModules()
    db = (await import('@/services/db')).default
    ;({ useEntriesStore } = await import('../entries'))
    const { useLockStore } = await import('../lock')
    const { useConfigStore } = await import('../config')
    statuses.length = 0
    serverName = `first-sync-${Date.now()}-${count++}`
    server = new PouchDB(serverName, { adapter: 'memory' })
    keyring = await generateKeyring()
    settings = {
      v: 2,
      keyId: keyring.keyId,
      slots: [await createPassphraseSlot(keyring, PASSPHRASE)],
    }
    setActivePinia(createPinia())
    lock = useLockStore()
    await lock.load()
    config = useConfigStore()
    Object.assign(config, { remoteUrl: serverName, remoteUsername: 'u', remotePassword: 'p' })
  }, 90000)

  afterEach(() => {
    db.stopSync()
  })

  it('knows that the diary is encrypted before the first entry arrives', async () => {
    for (let i = 0; i < ENTRIES; i++) await server.put(await sealed(i))
    // Last, as after a changed passphrase: sync alone would bring it last too
    await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })

    const known: boolean[] = []
    const store = useEntriesStore()
    store.$subscribe(() => known.push(lock.encryptionEnabled))
    sync()
    await expect.poll(() => known.length, { timeout: 20000 }).toBeGreaterThan(0)
    expect(known[0]).toBe(true)
    await expect(store.addEntry({ title: 'a', content: 'b' })).rejects.toThrow('not unlocked')
    await expect(lock.enableEncryption(PASSPHRASE)).rejects.toThrow()
    await status('paused')
    expect(await lock.unlockEncryption(PASSPHRASE)).toBe(true)
  }, 60000)

  it('does not sync a second key into the diary', async () => {
    await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })
    await lock.enableEncryption('another passphrase entirely')
    const ownKey = lock.encryptionSettings!.keyId
    sync()
    await status('error')
    const stored = await serverKeyId()
    expect(stored.keyId).toBe(keyring.keyId)
    expect(stored._conflicts).toBeUndefined()
    expect(lock.encryptionSettings!.keyId).toBe(ownKey)
    expect(lock.keyring).not.toBeNull()
  }, 60000)

  it('takes over new keys after encryption was turned off and on again elsewhere', async () => {
    const { rev } = await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })
    sync()
    await status('paused')
    db.stopSync()
    expect(lock.encryptionSettings?.keyId).toBe(keyring.keyId)
    await server.remove(ENCRYPTION_SETTINGS_ID, rev)
    await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings, keyId: 'new' })
    statuses.length = 0
    sync()
    await status('paused')
    await expect.poll(() => lock.encryptionSettings?.keyId).toBe('new')
  }, 60000)

  it('shows the first entries without a reload, and that their key is missing', async () => {
    for (let i = 0; i < 3; i++) await server.put(await sealed(i))
    const store = useEntriesStore()
    await store.loadEntries()
    expect(store.entries).toHaveLength(0)
    sync()
    await expect.poll(() => store.entries.length, { timeout: 20000 }).toBe(3)
    expect(store.encryptionInfoMissing).toBe(true)
    expect(store.hideEntries).toBe(true)
  }, 60000)

  it('notices settings that an interrupted sync stored without reporting them', async () => {
    await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })
    await db.saveGlobalEncryptionSettings(settings)
    expect(lock.encryptionEnabled).toBe(false)
    sync()
    await status('paused')
    await expect.poll(() => lock.encryptionEnabled).toBe(true)
  }, 60000)

  it('refuses a new key while entries here are encrypted with another', async () => {
    await db.replaceEntryDoc(await sealed(1))
    await expect(lock.enableEncryption(PASSPHRASE)).rejects.toThrow()
    expect(lock.encryptionEnabled).toBe(false)
  })

  describe('turned on by the user', () => {
    const onServer = async () => (await server.allDocs({ include_docs: true })).rows
    const write = () => useEntriesStore().addEntry({ title: 'Readable', content: 'x' })

    it('waits until the diary is encrypted, and then uploads nothing readable', async () => {
      await write()
      await config.enableSync()
      expect(config.syncNeeds).toBe('encryption')
      expect(config.syncEnabled).toBe(false)
      expect(await onServer()).toHaveLength(0)

      await lock.enableEncryption(PASSPHRASE)
      await config.enableSync()
      expect(config.syncNeeds).toBeNull()
      await expect.poll(async () => (await onServer()).length, { timeout: 20000 }).toBeGreaterThan(1)
      await expect.poll(() => config.syncStatus, { timeout: 20000 }).toBe('paused')
      expect(JSON.stringify(await onServer())).not.toContain('Readable')
    }, 60000)

    it("asks for the passphrase of the server's diary before readable entries leave", async () => {
      await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })
      await write()
      await config.enableSync()
      expect(config.syncNeeds).toBe('passphrase')
      expect(config.syncEnabled).toBe(false)

      await lock.unlockEncryption(PASSPHRASE)
      await config.enableSync()
      expect(config.syncEnabled).toBe(true)
      await expect.poll(async () => (await onServer()).length, { timeout: 20000 }).toBeGreaterThan(1)
      expect(JSON.stringify(await onServer())).not.toContain('Readable')
    }, 60000)

    describe('with a server that has another diary', () => {
      const plain = (id: string) => ({ _id: `entries/${id}`, date: '', timestamp: 1, title: id })
      const answer = async (merge: boolean) => {
        const { useDialogStore } = await import('../dialog')
        return vi.spyOn(useDialogStore(), 'open').mockResolvedValue(merge)
      }
      // Resetting the database for the next test hangs while sync is starting
      const synced = () =>
        expect.poll(() => config.syncStatus, { timeout: 20000 }).toBe('paused')

      it('asks before it merges the two, and only once', async () => {
        await write()
        await server.put(plain('theirs'))
        const asked = await answer(false)
        await config.enableSync()
        expect(asked).toHaveBeenCalledOnce()
        expect(config.syncNeeds).toBeNull()
        expect(config.syncEnabled).toBe(false)
        expect(await onServer()).toHaveLength(1)

        asked.mockClear().mockResolvedValue(true)
        await config.enableSync()
        await lock.enableEncryption(PASSPHRASE)
        await config.enableSync()
        expect(config.syncEnabled).toBe(true)
        expect(asked).toHaveBeenCalledOnce()
        await synced()
      }, 60000)

      it('does not ask if they have an entry in common', async () => {
        await write()
        await server.bulkDocs([plain('theirs'), plain((await db.listEntryIds())[0].slice(8))])
        const asked = await answer(false)
        await config.enableSync()
        expect(asked).not.toHaveBeenCalled()
        expect(config.syncNeeds).toBe('encryption')
      }, 60000)

      it('keeps the sync that is on if the new server should not be merged', async () => {
        await lock.enableEncryption(PASSPHRASE)
        await write()
        await config.enableSync()
        await synced()
        const other = new PouchDB(`${serverName}-other`, { adapter: 'memory' })
        await other.put(plain('theirs'))
        await answer(false)
        const change = { url: `${serverName}-other`, username: 'u', password: 'p' }
        expect(await config.changeSync(change)).toBe(false)
        expect(config.syncEnabled).toBe(true)
        expect(config.remoteUrl).toBe(serverName)

        await other.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })
        await expect(config.changeSync(change)).rejects.toThrow('different encryption key')
        expect(config.syncEnabled).toBe(true)
        expect(config.remoteUrl).toBe(serverName)
        expect((await other.allDocs()).rows).toHaveLength(2)
      }, 60000)
    })

    it('starts right away on a device without entries', async () => {
      await server.put({ _id: ENCRYPTION_SETTINGS_ID, ...settings })
      await config.enableSync()
      expect(config.syncNeeds).toBeNull()
      expect(config.syncEnabled).toBe(true)
      expect(lock.encryptionEnabled).toBe(true)
    }, 60000)

    it('makes no second key if the one of the server is missing there', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      await server.put(await sealed(1))
      await config.enableSync()
      expect(config.syncNeeds).toBeNull()
      expect(config.syncEnabled).toBe(false)
      expect(config.syncError).toContain('key information is missing')
    }, 60000)
  })
})
