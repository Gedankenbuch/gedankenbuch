/**
 * Encrypted backup files, streamed so diaries of many gigabytes work: neither
 * writing nor reading ever holds more than one entry or one attachment in
 * memory.
 *
 * File layout
 *   "GDBKUP02"                      8-byte magic
 *   u32 big-endian header length    followed by the header, UTF-8 JSON:
 *     { format, v: 3, encryption, id, app, created }
 *     `v` changes only when older apps can no longer read the file.
 *     `encryption` holds the key slots of the diary (see e2e.ts), so the
 *     passphrase or the recovery key of that time opens the file. `id` is
 *     random. `app` is the version that wrote the file, `created` the time.
 *   records, each: u32 length, then 12-byte IV + AES-256-GCM ciphertext
 *
 * The key of a file is derived from the diary secret and `id`, so it is used
 * for this file only. Each record's additional data binds the SHA-256 of the
 * header and the record's position, so records can't be reordered, dropped or
 * moved between files. Record plaintext starts with a type byte:
 *   1  entry: UTF-8 JSON of the readable entry, with attachments listed as
 *      { name, contentType, size } and their bytes in the records after it.
 *      Pages (ids starting with "pages/") are stored the same way, as
 *      { _id, body }; versions that don't know pages skip them on restore.
 *   2  attachment bytes, one record per attachment
 *   3  end: UTF-8 JSON { entries }, the number of type 1 records; a file without it is incomplete
 *
 * Format v2, which is still read, had a password of its own:
 *   `kdf: { name: 'PBKDF2-SHA256', salt, iterations }` instead of `encryption`,
 *   and the key was PBKDF2-SHA256(password, salt, iterations).
 */
import type { Entry, MediaAttachment } from '@/types'
import type { Page } from '@/types/page'
import { localDateKey } from '@/utils/localDate'
import { pageBody } from './pageCrypto'
import {
  base64ToBytes,
  bytesToBase64,
  deriveBackupKey,
  isEncryptionSettings,
  unlockKeyring,
  type EncryptionSettings,
  type Keyring,
} from './e2e'

const MAGIC = new TextEncoder().encode('GDBKUP02')
const FORMAT = 'gedankenbuch-backup'
const TYPE_ENTRY = 1
const TYPE_ATTACHMENT = 2
const TYPE_END = 3
/** Refuse records larger than this when reading (a corrupt length). */
const MAX_RECORD = 1024 * 1024 * 1024

type Header = {
  format: typeof FORMAT
  /** The first two are missing in older files of v2 */
  app?: string
  created?: string
} & (
  | { v: 2; kdf: { name: 'PBKDF2-SHA256'; salt: string; iterations: number } }
  | { v: 3; encryption: EncryptionSettings; id: string }
)

type AttachmentMeta = { name: string; contentType: string; size: number }
type EntryRecord = Omit<
  Entry,
  '_rev' | '_attachments' | 'encryptedData' | 'encryptedTags' | 'isEncrypted'
> & { attachments: AttachmentMeta[] }

export type BackupAttachment = { name: string; contentType: string; data: Blob }

/** Where backup bytes go: a file on disk, or memory that becomes a Blob. */
export interface BackupSink {
  write(chunk: Uint8Array<ArrayBuffer>): Promise<void>
  close(): Promise<void>
}

export class BackupPasswordError extends Error {
  constructor() {
    super('Wrong passphrase or backup password')
    this.name = 'BackupPasswordError'
  }
}

export class BackupFormatError extends Error {
  constructor(detail = 'Not a Gedankenbuch backup file') {
    super(detail)
    this.name = 'BackupFormatError'
  }
}

/** The file is fine, but this app is too old for it. */
export class BackupVersionError extends Error {
  constructor() {
    super('Made by a newer version of the app')
    this.name = 'BackupVersionError'
  }
}

const enc = new TextEncoder()
const dec = new TextDecoder()

function u32(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, n)
  return b
}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey(
    'raw',
    enc.encode(password.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
}

async function headerDigest(headerBytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return bytesToBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', headerBytes)))
}

const recordAad = (v: Header['v'], digest: string, index: number) =>
  enc.encode(`gedankenbuch/backup/v${v}/${digest}/${index}`)

/** Writes a backup into `sink`, one entry at a time. */
export class BackupWriter {
  private index = 0
  private entries = 0

  private constructor(
    private sink: BackupSink,
    private key: CryptoKey,
    private digest: string,
  ) {}

  /** `encryption` are the settings that `keyring` belongs to. */
  static async create(
    sink: BackupSink,
    keyring: Keyring,
    encryption: EncryptionSettings,
  ): Promise<BackupWriter> {
    const id = bytesToBase64(crypto.getRandomValues(new Uint8Array(16)))
    const header: Header = {
      format: FORMAT,
      v: 3,
      encryption: { v: encryption.v, keyId: encryption.keyId, slots: encryption.slots },
      id,
      app: __APP_VERSION__,
      created: new Date().toISOString(),
    }
    const headerBytes = enc.encode(JSON.stringify(header))
    await sink.write(MAGIC)
    await sink.write(u32(headerBytes.length))
    await sink.write(headerBytes)
    const key = await deriveBackupKey(keyring, id)
    return new BackupWriter(sink, key, await headerDigest(headerBytes))
  }

  private async record(type: number, body: Uint8Array<ArrayBuffer>) {
    const plain = new Uint8Array(1 + body.length)
    plain[0] = type
    plain.set(body, 1)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const cipher = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: recordAad(3, this.digest, this.index++) },
        this.key,
        plain,
      ),
    )
    await this.sink.write(u32(12 + cipher.length))
    await this.sink.write(iv)
    await this.sink.write(cipher)
  }

  /** Adds one readable entry and its attachments. */
  async addEntry(entry: Entry, attachments: BackupAttachment[]): Promise<void> {
    const { _rev, _attachments, encryptedData, encryptedTags, encryptedJourney, isEncrypted, ...fields } = entry
    void _rev
    void _attachments
    void encryptedData
    void encryptedTags
    void encryptedJourney
    void isEncrypted
    await this.addDocument(fields, attachments)
  }

  /** Adds one readable page and its attachments. */
  async addPage(page: Page, attachments: BackupAttachment[]): Promise<void> {
    await this.addDocument({ _id: page._id, body: pageBody(page) }, attachments)
  }

  private async addDocument(fields: object, attachments: BackupAttachment[]): Promise<void> {
    const rec = {
      ...fields,
      attachments: attachments.map((a) => ({
        name: a.name,
        contentType: a.contentType,
        size: a.data.size,
      })),
    }
    await this.record(TYPE_ENTRY, enc.encode(JSON.stringify(rec)))
    for (const a of attachments) {
      await this.record(TYPE_ATTACHMENT, new Uint8Array(await a.data.arrayBuffer()))
    }
    this.entries++
  }

  async finish(): Promise<number> {
    await this.record(TYPE_END, enc.encode(JSON.stringify({ entries: this.entries })))
    await this.sink.close()
    return this.entries
  }
}

/** Reads what a backup says about itself, which isn't encrypted. */
async function readHeader(file: Blob) {
  const incomplete = () => new BackupFormatError('The backup file is incomplete')
  const start = new Uint8Array(await file.slice(0, MAGIC.length + 4).arrayBuffer())
  if (start.length < MAGIC.length + 4) throw new BackupFormatError()
  if (MAGIC.some((b, i) => b !== start[i])) throw new BackupFormatError()
  const length = new DataView(start.buffer).getUint32(MAGIC.length)
  if (length > 64 * 1024) throw new BackupFormatError()
  const end = start.length + length
  if (end > file.size) throw incomplete()
  const bytes = new Uint8Array(await file.slice(start.length, end).arrayBuffer())
  let header: Header
  try {
    header = JSON.parse(dec.decode(bytes))
  } catch {
    throw new BackupFormatError()
  }
  if (header.format !== FORMAT) throw new BackupFormatError()
  if ((header.v as number) > 3) throw new BackupVersionError()
  const known =
    header.v === 3
      ? isEncryptionSettings(header.encryption) && typeof header.id === 'string'
      : header.v === 2 && header.kdf?.name === 'PBKDF2-SHA256'
  if (!known) throw new BackupFormatError()
  return { header, bytes, end }
}

/** The key slots of the diary in this backup; null if the file has a password of its own. */
export async function backupEncryption(file: Blob): Promise<EncryptionSettings | null> {
  const { header } = await readHeader(file)
  if (header.v !== 3) return null
  const { v, keyId, slots } = header.encryption
  return { v, keyId, slots }
}

async function fileKey(header: Header, secret: string | Keyring): Promise<CryptoKey> {
  if (header.v === 2) {
    if (typeof secret !== 'string') throw new BackupPasswordError()
    return passwordKey(secret, base64ToBytes(header.kdf.salt), header.kdf.iterations)
  }
  const keyring =
    typeof secret === 'string' ? await unlockKeyring(header.encryption, secret.trim()) : secret
  if (keyring?.keyId !== header.encryption.keyId) throw new BackupPasswordError()
  return deriveBackupKey(keyring, header.id)
}

/** Finds the key and returns what reads the records one after the other. */
async function openBackup(file: Blob, secret: string | Keyring) {
  const { header, bytes: headerBytes, end } = await readHeader(file)
  let offset = end
  const read = async (n: number): Promise<Uint8Array<ArrayBuffer>> => {
    if (offset + n > file.size) throw new BackupFormatError('The backup file is incomplete')
    const bytes = new Uint8Array(await file.slice(offset, offset + n).arrayBuffer())
    offset += n
    return bytes
  }
  const readU32 = async () => new DataView((await read(4)).buffer).getUint32(0)

  const key = await fileKey(header, secret)
  const digest = await headerDigest(headerBytes)

  let index = 0
  const nextRecord = async (): Promise<{ type: number; body: Uint8Array<ArrayBuffer> }> => {
    const len = await readU32()
    if (len < 12 + 16 + 1 || len > MAX_RECORD) throw new BackupFormatError('Damaged backup file')
    const sealed = await read(len)
    let plain: Uint8Array<ArrayBuffer>
    try {
      plain = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: sealed.subarray(0, 12), additionalData: recordAad(header.v, digest, index) },
          key,
          sealed.subarray(12),
        ),
      )
    } catch {
      // In v2, only the first record tells a wrong password from a damaged file
      throw index === 0 && header.v === 2 ? new BackupPasswordError() : new BackupFormatError('Damaged backup file')
    }
    index++
    return { type: plain[0], body: plain.subarray(1) }
  }
  return { nextRecord, position: () => offset }
}

/** Throws if the backup doesn't open with `secret`, or is damaged at its start. */
export async function checkBackup(file: Blob, secret: string | Keyring): Promise<void> {
  await (await openBackup(file, secret)).nextRecord()
}

/**
 * Reads a backup and calls `onEntry` for each entry and page, with attachments as
 * Blobs, in file order. `secret` is the diary's keyring, its passphrase or
 * recovery key, or the password of an older file. Throws BackupFormatError for
 * a damaged or incomplete file and BackupPasswordError for a wrong secret.
 * Entries already passed to `onEntry` before a later record fails are not
 * undone, which is safe because restoring only ever adds missing entries.
 */
export async function readBackup(
  file: Blob,
  secret: string | Keyring,
  onEntry: (entry: Entry, done: { bytes: number; total: number }) => Promise<void>,
): Promise<number> {
  const { nextRecord, position } = await openBackup(file, secret)
  let count = 0
  for (;;) {
    const rec = await nextRecord()
    if (rec.type === TYPE_END) {
      const { entries } = JSON.parse(dec.decode(rec.body)) as { entries: number }
      if (entries !== count) throw new BackupFormatError('Damaged backup file')
      return count
    }
    if (rec.type !== TYPE_ENTRY) throw new BackupFormatError('Damaged backup file')
    const { attachments, ...fields } = JSON.parse(dec.decode(rec.body)) as EntryRecord
    const entry: Entry = { ...fields }
    if (attachments.length) {
      const atts: Record<string, MediaAttachment> = {}
      for (const meta of attachments) {
        const att = await nextRecord()
        if (att.type !== TYPE_ATTACHMENT || att.body.length !== meta.size) {
          throw new BackupFormatError('Damaged backup file')
        }
        atts[meta.name] = {
          content_type: meta.contentType,
          data: new Blob([att.body], { type: meta.contentType }),
        }
      }
      entry._attachments = atts
    }
    count++
    await onEntry(entry, { bytes: position(), total: file.size })
  }
}

/**
 * Collects backup bytes into a Blob. Parts are folded into the Blob every
 * 32 MB so the browser can move them out of JavaScript memory.
 */
export class BlobSink implements BackupSink {
  private blob = new Blob([])
  private parts: Uint8Array<ArrayBuffer>[] = []
  private pending = 0
  async write(chunk: Uint8Array<ArrayBuffer>) {
    this.parts.push(chunk)
    this.pending += chunk.length
    if (this.pending >= 32 * 1024 * 1024) this.flush()
  }
  private flush() {
    this.blob = new Blob([this.blob, ...this.parts], { type: 'application/octet-stream' })
    this.parts = []
    this.pending = 0
  }
  async close() {
    this.flush()
  }
  result(): Blob {
    return this.blob
  }
}

export function backupFileName(date = new Date()): string {
  return `gedankenbuch-backup-${localDateKey(date)}.gdbackup`
}
