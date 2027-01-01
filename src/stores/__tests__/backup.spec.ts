/**
 * Backup export and restore against the real (in-memory) PouchDB, with and
 * without end-to-end encryption.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import db from '@/services/db'
import { OLD_BACKUP_PASSWORD, oldBackup } from '@/services/__tests__/oldBackup'
import { settle } from './settle'
import { useLockStore } from '../lock'
import { useEntriesStore } from '../entries'
import { usePagesStore } from '../pages'
import { planImport } from '@/services/markdownImport'
import { readZip } from '@/utils/unzip'
import { BackupFormatError, BackupPasswordError, BlobSink } from '@/services/backup'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const PASSPHRASE = 'correct horse battery staple'

async function bytes(b: Blob | Buffer): Promise<number[]> {
  return Array.from(b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b)
}

describe('backup', () => {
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
    await lock.unlock('1234')
    const entry = await entries.addEntry({
      title: 'Geheimnis',
      content: '<p>Liebesbrief</p>',
      tags: ['urlaub'],
      location: { latitude: 47.5, longitude: 9.7, address: 'See' },
      timestamp: Date.now(),
    })
    id = entry!._id
    await lock.enableEncryption(PASSPHRASE)
    await entries.uploadEntryAudio(
      id,
      new File([new Uint8Array([4, 5, 6])], 'voice.webm', { type: 'audio/webm' }),
    )
    await entries.addEntry({ title: 'Second', content: 'two', timestamp: Date.now() - 1000 })
  }, 90000)

  afterEach(async () => {
    await settle(entries)
  })

  async function exportFile(): Promise<{ file: Blob; count: number }> {
    const sink = new BlobSink()
    const count = await entries.exportBackup(sink)
    return { file: sink.result(), count }
  }

  async function wipe() {
    await settle(entries)
    await db.reset()
    setActivePinia(createPinia())
    lock = useLockStore()
    entries = useEntriesStore()
    await lock.load()
  }

  it('contains no readable content and needs the right password', async () => {
    const { file, count } = await exportFile()
    expect(count).toBe(2)
    const text = new TextDecoder('latin1').decode(await file.arrayBuffer())
    for (const word of ['Geheimnis', 'Liebesbrief', 'urlaub', 'voice']) {
      expect(text).not.toContain(word)
    }
    await expect(entries.restoreBackup(file, 'wrong password!')).rejects.toBeInstanceOf(
      BackupPasswordError,
    )
    await expect(entries.restoreBackup(new Blob(['{}']), PASSPHRASE)).rejects.toBeInstanceOf(
      BackupFormatError,
    )
  }, 90000)

  it('restores entries and attachments into an empty diary', async () => {
    const { file } = await exportFile()
    await wipe()
    expect(await db.listEntryIds()).toHaveLength(0)

    expect(await entries.restoreBackup(file, PASSPHRASE)).toEqual({ restored: 2, skipped: 0, pages: 0 })
    const doc = await db.getEntry(id)
    expect(doc.title).toBe('Geheimnis')
    expect(doc.tags).toEqual(['urlaub'])
    expect(doc.location?.latitude).toBe(47.5)
    expect(await bytes(await db.getAttachment(id, 'voice.webm'))).toEqual([4, 5, 6])

    // Restoring again adds nothing and changes nothing
    expect(await entries.restoreBackup(file, PASSPHRASE)).toEqual({ restored: 0, skipped: 2, pages: 0 })
  }, 90000)

  it('keeps milestones from before 1970', async () => {
    const timestamp = Date.UTC(1951, 4, 19, 11)
    const { _id } = await entries.addEntry({ timestamp, title: 'Hochzeit', milestone: true })
    const { file } = await exportFile()
    await wipe()

    await entries.restoreBackup(file, PASSPHRASE)
    expect(await db.getMilestones()).toMatchObject([{ _id, timestamp, title: 'Hochzeit' }])
  }, 90000)

  it('restores into a diary with another key', async () => {
    const { file } = await exportFile()

    await wipe()
    await lock.setPin('1234')
    await lock.unlock('1234')
    await lock.enableEncryption('another passphrase here')

    expect(await entries.restoreBackup(file, PASSPHRASE)).toEqual({ restored: 2, skipped: 0, pages: 0 })
    const stored = await db.getEntry(id)
    expect(stored.isEncrypted).toBe(true)
    expect(JSON.stringify(stored)).not.toContain('Geheimnis')
    expect(Object.keys(stored._attachments!)[0].startsWith('e2:')).toBe(true)

    const view = entries.entries.find((e) => e._id === id)!
    expect(view.title).toBe('Geheimnis')
    expect(await bytes(await entries.getEntryImage(id, 'voice.webm'))).toEqual([4, 5, 6])
  }, 60000)

  it('refuses to back up or restore while encryption is locked on this device', async () => {
    const { file } = await exportFile()
    lock.keyring = null
    await expect(entries.exportBackup(new BlobSink())).rejects.toThrow()
    await expect(entries.restoreBackup(file, PASSPHRASE)).rejects.toThrow()
  }, 90000)

  it('makes no backup of a diary without encryption', async () => {
    await wipe()
    await expect(entries.exportBackup(new BlobSink())).rejects.toThrow()
  }, 90000)

  it('restores an older backup with its password', async () => {
    expect(await entries.restoreBackup(oldBackup(), OLD_BACKUP_PASSWORD)).toMatchObject({
      restored: 1,
    })
  }, 90000)

  it('exports an encrypted diary as a readable book, but not while it is locked', async () => {
    const heads = await db.listEntryHeads()
    expect(heads.map((h) => h.id).indexOf(id)).toBe(1) // oldest first
    const options = {
      format: 'html' as const,
      title: 'Diary',
      period: '2026',
      locale: 'en',
      timeFormat: 'auto' as const,
      labels: {
        contents: '',
        cover: '',
        photo: '',
        tags: 'Tags',
        previous: '',
        next: '',
        audioOmitted: '',
      },
    }
    const sink = new BlobSink()
    await entries.exportBook(heads, sink, options)
    const text = new TextDecoder().decode(await sink.result().arrayBuffer())
    for (const word of ['Geheimnis', 'Liebesbrief', 'Tags: urlaub', 'See']) {
      expect(text).toContain(word)
    }
    lock.keyring = null
    await expect(entries.exportBook(heads, new BlobSink(), options)).rejects.toThrow()
  }, 90000)

  it('leaves locked collections out of readable exports unless asked', async () => {
    const pages = usePagesStore()
    await pages.create({ kind: 'other', title: 'Secret place', content: '', tag: 'urlaub', restricted: true })
    const heads = await db.listEntryHeads()
    const labels = { entries: 'E', collections: 'C', files: 'F', kinds: { other: 'O' } }
    const exported = async (includeLocked: boolean) => {
      const sink = new BlobSink()
      await entries.exportMarkdown(heads, sink, {
        title: 'Diary',
        period: '2026',
        labels,
        allPages: true,
        includeLocked,
      })
      return new TextDecoder().decode(await sink.result().arrayBuffer())
    }
    const without = await exported(false)
    expect(without).toContain('Liebesbrief')
    expect(without).not.toContain('urlaub')
    expect(without).not.toContain('Secret place')
    const all = await exported(true)
    expect(all).toContain('  - "urlaub"')
    expect(all).toContain('C/O/Secret place.md')
    lock.keyring = null
    await expect(exported(false)).rejects.toThrow()
  }, 90000)

  it('imports what it exported as Markdown, encrypted like any other entry', async () => {
    await usePagesStore().create({ kind: 'other', title: 'Holidays', content: '', tag: 'urlaub' })
    const sink = new BlobSink()
    const labels = { entries: 'E', collections: 'C', files: 'F', kinds: { other: 'O' } }
    await entries.exportMarkdown(await db.listEntryHeads(), sink, {
      title: 'Diary',
      period: '2026',
      labels,
    })
    await wipe()
    await lock.setPin('1234')
    await lock.unlock('1234')
    await lock.enableEncryption('another passphrase here')

    const source = await readZip(sink.result())
    const plan = await planImport([source], { ids: new Set(), tags: [], pages: [] })
    const love = plan.entries.find((e) => e.entry._id === id)!
    const other = plan.entries.find((e) => e !== love)!
    // One recording can't be read
    other.files = [{ ...love.files[0], file: { path: 'x', read: () => Promise.reject(new Error()) } }]
    expect(await entries.importEntries(plan.entries, plan.pages)).toBe(1)

    const stored = await db.getEntry(id)
    expect(stored.isEncrypted).toBe(true)
    expect(JSON.stringify(stored)).not.toContain('Geheimnis')
    expect(Object.keys(stored._attachments!)[0].startsWith('e2:')).toBe(true)
    const view = entries.entries.find((e) => e._id === id)!
    expect([view.title, view.content, view.tags]).toEqual([
      'Geheimnis',
      '<p>Liebesbrief</p>',
      ['urlaub'],
    ])
    expect(await bytes(await entries.getEntryImage(id, 'voice.webm'))).toEqual([4, 5, 6])
    expect(usePagesStore().pages.map((p) => [p.title, p.tag])).toEqual([['Holidays', 'urlaub']])
  }, 90000)

  it('detects truncated and tampered files', async () => {
    const { file } = await exportFile()
    await wipe()
    const truncated = file.slice(0, file.size - 10)
    await expect(entries.restoreBackup(truncated, PASSPHRASE)).rejects.toBeInstanceOf(
      BackupFormatError,
    )
    const bytes = new Uint8Array(await file.arrayBuffer())
    bytes[bytes.length - 20] ^= 1
    await expect(entries.restoreBackup(new Blob([bytes]), PASSPHRASE)).rejects.toBeInstanceOf(
      BackupFormatError,
    )
    // Entries before the damage were added; a full restore completes the rest
    const result = await entries.restoreBackup(file, PASSPHRASE)
    expect(result.restored + result.skipped).toBe(2)
    expect(await db.listEntryIds()).toHaveLength(2)
  }, 90000)

  it('round-trips large attachments', async () => {
    const big = new Uint8Array(12 * 1024 * 1024)
    for (let i = 0; i < big.length; i += 4096) big[i] = i % 251
    await entries.uploadEntryAudio(id, new File([big], 'long.webm', { type: 'audio/webm' }))
    const { file } = await exportFile()
    await wipe()
    expect(await entries.restoreBackup(file, PASSPHRASE)).toEqual({ restored: 2, skipped: 0, pages: 0 })
    const raw = await db.getAttachment(id, 'long.webm')
    const back = raw instanceof Blob ? new Uint8Array(await raw.arrayBuffer()) : new Uint8Array(raw)
    expect(back.length).toBe(big.length)
    expect(back[4096 * 7]).toBe(big[4096 * 7])
  }, 120000)
})
