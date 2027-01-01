/** Automatic backups against the real (in-memory) PouchDB and a folder in memory. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import db from '@/services/db'
import type { BackupFolder } from '@/services/backupFolder'
import { fakeFolder } from '@/services/__tests__/fakeFolder'
import { settle } from './settle'
import { useBackupStore } from '../backup'
import { useEntriesStore } from '../entries'
import { useLockStore } from '../lock'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))
const stored = vi.hoisted(() => ({ folder: null as unknown }))
vi.mock('@/services/backupFolder', async (original) => ({
  ...(await original<typeof import('@/services/backupFolder')>()),
  canPickFolder: () => true,
  loadFolder: async () => stored.folder,
  saveFolder: async (folder: BackupFolder) => (stored.folder = folder),
}))

const PASSPHRASE = 'correct horse battery staple'
const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

describe('automatic backup', () => {
  let lock: ReturnType<typeof useLockStore>
  let entries: ReturnType<typeof useEntriesStore>
  let backup: ReturnType<typeof useBackupStore>
  let disk: ReturnType<typeof fakeFolder>

  const write = (text: string) => entries.addEntry({ title: text, content: `<p>${text}</p>` })
  const setUp = () => backup.setFolder(disk.folder)
  /** Like closing the app, opening it again and unlocking it */
  const restart = async (unlock = true) => {
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
    if (unlock) await lock.unlock('1234')
  }
  /** Lets `ms` pass on the clock while the database works in real time. */
  const pass = async (ms: number) => {
    vi.setSystemTime(Date.now() + ms)
    const before = backup.config?.lastAt
    await vi.advanceTimersByTimeAsync(2 * MINUTE)
    await vi.waitFor(() => expect(backup.config?.lastAt).not.toBe(before), 500).catch(() => {})
    await vi.waitFor(() => expect(backup.running).toBe(false), 10000)
  }
  const restore = async (name = [...disk.files.keys()].sort().at(-1)!) => {
    await db.reset()
    setActivePinia(createPinia())
    await useLockStore().load()
    return useEntriesStore().restoreBackup(disk.files.get(name)!, PASSPHRASE)
  }

  beforeEach(async () => {
    await db.reset()
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
    await lock.setPin('1234', { lock: false })
    await lock.enableEncryption(PASSPHRASE)
    disk = fakeFolder()
    stored.folder = null
    await write('First')
    backup = useBackupStore()
  }, 90000)
  afterEach(async () => {
    vi.useRealTimers()
    await settle()
  })

  it('makes a first backup that opens with the passphrase', async () => {
    await setUp()
    expect(backup.state).toBe('ok')
    expect(disk.files.size).toBe(1)
    expect(await db.getLastBackupAt()).not.toBeNull()
    expect(await restore()).toMatchObject({ restored: 1 })
  }, 90000)

  it('goes on by itself after a restart, as often as chosen, if something changed', async () => {
    await setUp()
    await restart()
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'], now: Date.now() })
    backup = useBackupStore()
    await backup.start()

    const first = backup.config!.lastAt
    await pass(8 * DAY)
    expect(backup.config!.lastAt).toBe(first)

    await write('Second')
    await backup.setInterval('manual')
    await pass(MINUTE)
    expect(backup.config!.lastAt).toBe(first)
    await backup.setInterval('month')
    await pass(MINUTE)
    expect(backup.config!.lastAt).toBe(first)
    await backup.setInterval('week')
    await pass(MINUTE)
    expect(backup.config!.lastAt).toBeGreaterThan(first!)
    vi.useRealTimers()
    expect(await restore()).toMatchObject({ restored: 2 })
  }, 90000)

  it('waits for a click if the browser wants to ask about the folder', async () => {
    await setUp()
    await restart()
    backup = useBackupStore()
    await backup.start()
    disk.access.query = 'prompt'
    expect(await backup.backUp()).toBe(false)
    expect(backup.state).toBe('waiting')
    expect(await backup.backUp(true)).toBe(true)
    expect(backup.state).toBe('ok')
  }, 90000)

  it('asks soon after the unlock when a weekly backup is due', async () => {
    await setUp()
    await db.saveBackupConfig({ ...backup.config!, lastAt: Date.now() - 8 * DAY, seq: 0 })
    disk.access.query = 'prompt'
    await restart(false)
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    backup = useBackupStore()
    await backup.start()
    await vi.advanceTimersByTimeAsync(20 * 1000)
    expect(backup.state).toBe('ok')

    vi.useRealTimers()
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    await lock.unlock('1234')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(6 * 1000)
    await vi.waitFor(() => expect(backup.state).toBe('waiting'), 5000)
    vi.useRealTimers()
    expect(await backup.backUp(true)).toBe(true)
    expect(backup.state).toBe('ok')
  }, 90000)

  it('says so when the diary is no longer encrypted', async () => {
    await backup.start()
    await setUp()
    await lock.disableEncryption()
    expect(backup.state).toBe('failed')
    expect(await backup.backUp()).toBe(false)
    expect(disk.files.size).toBe(1)
  }, 90000)

  it('forgets the key from when backups had a password of their own', async () => {
    await setUp()
    const old = { ...backup.config!, salt: 'c2FsdA==', iterations: 1000, key: 'old-key' }
    await db.saveBackupConfig(old)
    await restart()
    expect(await db.getBackupConfig()).toEqual(backup.config)
    const saved = vi.spyOn(db, 'saveBackupConfig')
    await db.getBackupConfig()
    expect(saved).not.toHaveBeenCalled()
  }, 90000)

  it('makes no backup while the diary is locked', async () => {
    await backup.start()
    await setUp()
    lock.lock()
    expect(lock.locked).toBe(true)
    expect(await backup.backUp()).toBe(false)
    expect(disk.files.size).toBe(1)
  }, 90000)

  it('says so if the folder is gone and removes a file that was never finished', async () => {
    await setUp()
    stored.folder = null
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await backup.backUp()).toBe(false)
    expect(backup.state).toBe('failed')
    expect(backup.failure).toBe('folder')

    stored.folder = disk.folder
    disk.files.set('half.gdbackup', new File([], 'half.gdbackup'))
    await db.saveBackupConfig({ ...backup.config!, unfinished: 'half.gdbackup' })
    expect(await backup.backUp()).toBe(true)
    expect(disk.files.has('half.gdbackup')).toBe(false)
    expect(backup.state).toBe('ok')
  }, 90000)

  it('offers the next download when it is due and something changed', async () => {
    const sink = { write: async () => {}, close: async () => {} }
    const save = async () => backup.noteDownload((await backup.download(sink as never)).seq)
    const look = async (ms: number) => {
      vi.setSystemTime(Date.now() + ms)
      await vi.advanceTimersByTimeAsync(2 * MINUTE)
      await vi.waitFor(() => expect(backup.downloadDue).toBe(true), 500).catch(() => {})
    }
    await save()
    expect(backup.config).toMatchObject({ folder: null, every: 'month' })
    expect(backup.state).toBe('off')

    await restart()
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'], now: Date.now() })
    backup = useBackupStore()
    await backup.start()
    await look(40 * DAY)
    expect(backup.downloadDue).toBe(false)

    await write('Second')
    await look(MINUTE)
    expect(backup.downloadDue).toBe(true)
    await save()
    expect(backup.downloadDue).toBe(false)

    await write('Third')
    await look(8 * DAY)
    expect(backup.downloadDue).toBe(false)
    await backup.setInterval('week')
    await look(MINUTE)
    expect(backup.downloadDue).toBe(true)
  }, 90000)
})
