/**
 * End-to-end encryption for diary entries (format v2).
 *
 * Key hierarchy
 * - A random 256-bit diary secret is created once, when encryption is
 *   enabled. HKDF turns it into the AES-256-GCM content key and the HMAC key
 *   for tag tokens. Neither derived key is extractable.
 * - The secret is synced only in wrapped form, in the `settings/encryption`
 *   doc, in two key slots: one wrapped with a key stretched from the
 *   passphrase (PBKDF2-SHA256, 600k iterations, random salt) and one wrapped
 *   with a key derived from a random 160-bit recovery key. Either slot
 *   unlocks the diary on a new device.
 * - Backup files carry the same slots. Each file has a key of its own, derived
 *   from the secret (see backup.ts).
 * - Each device also keeps a copy wrapped with its PIN key in `_local/config`
 *   (never synced), so a PIN unlock is enough on a device that was unlocked
 *   once.
 *
 * Every ciphertext is AES-GCM with a fresh random 96-bit IV, and its
 * additional authenticated data names what it is (entry fields, tag names,
 * attachment name or attachment body) and which document it belongs to, so a
 * server can't move ciphertext between entries or fields undetected.
 */
import { PASSWORD_KDF_ITERATIONS } from './crypto'

export const ENCRYPTION_SETTINGS_ID = 'settings/encryption'
const CIPHER_PREFIX = 'v2:'
const TAG_TOKEN_PREFIX = 't2:'
const ATTACHMENT_PREFIX = 'e2:'
export const ENCRYPTED_ATTACHMENT_TYPE = 'application/octet-stream'

const enc = new TextEncoder()
const dec = new TextDecoder()

export type PassphraseSlot = {
  kind: 'passphrase'
  kdf: 'PBKDF2-SHA256'
  salt: string
  iterations: number
  wrapped: string
}
export type RecoverySlot = { kind: 'recovery'; wrapped: string }
export type KeySlot = PassphraseSlot | RecoverySlot

/** The synced settings doc body. Holds no secret in the clear. */
export type EncryptionSettings = {
  v: 2
  /** Random id of this diary secret; bound into every wrapped copy. */
  keyId: string
  slots: KeySlot[]
}

export type Keyring = {
  keyId: string
  contentKey: CryptoKey
  tagKey: CryptoKey
  /** Raw secret, kept in memory only so it can be re-wrapped. */
  secret: Uint8Array<ArrayBuffer>
}

// ---------------------------------------------------------------- encoding

export function bytesToBase64(bytes: Uint8Array): string {
  // Chunked: spreading a large array into fromCharCode overflows the stack.
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(s)
}

export function base64ToBytes(str: string): Uint8Array<ArrayBuffer> {
  const bin = atob(str)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function toBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/')
  return base64ToBytes(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
}

// ---------------------------------------------------------------- AES-GCM

async function seal(
  key: CryptoKey,
  plain: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(aad) },
    key,
    plain,
  )
  const out = new Uint8Array(12 + cipher.byteLength)
  out.set(iv, 0)
  out.set(new Uint8Array(cipher), 12)
  return out
}

async function open(
  key: CryptoKey,
  data: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (data.length < 12 + 16) throw new Error('Ciphertext too short')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: data.subarray(0, 12), additionalData: enc.encode(aad) },
    key,
    data.subarray(12),
  )
  return new Uint8Array(plain)
}

// ---------------------------------------------------------------- keyring

async function deriveKeyring(keyId: string, secret: Uint8Array<ArrayBuffer>): Promise<Keyring> {
  const hkdf = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  const salt = enc.encode(`gedankenbuch/e2e/${keyId}`)
  const contentKey = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('gedankenbuch/e2e/content') },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  const tagKey = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('gedankenbuch/e2e/tags') },
    hkdf,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign'],
  )
  return { keyId, contentKey, tagKey, secret }
}

export async function generateKeyring(): Promise<Keyring> {
  const keyId = toBase64Url(crypto.getRandomValues(new Uint8Array(12)))
  return deriveKeyring(keyId, crypto.getRandomValues(new Uint8Array(32)))
}

/** The key for one backup file, whose random id is `backupId`. */
export async function deriveBackupKey(keyring: Keyring, backupId: string): Promise<CryptoKey> {
  const hkdf = await crypto.subtle.importKey('raw', keyring.secret, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: enc.encode(`gedankenbuch/e2e/${keyring.keyId}`),
      info: enc.encode(`gedankenbuch/backup/${backupId}`),
    },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

// ---------------------------------------------------------------- recovery key

// Crockford base32: no I, L, O or U, so it reads back reliably.
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const RECOVERY_BYTES = 20 // 160 bits -> 32 characters

/** A fresh recovery key, formatted as 8 groups of 4 characters. */
export function generateRecoveryKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY_BYTES))
  let bits = 0
  let value = 0
  let out = ''
  for (const b of bytes) {
    value = (value << 8) | b
    bits += 8
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
    value &= (1 << bits) - 1
  }
  return out.match(/.{4}/g)!.join('-')
}

/** Parses a typed recovery key, or returns null if it can't be one. */
export function parseRecoveryKey(input: string): Uint8Array<ArrayBuffer> | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (s.length !== 32) return null
  const out = new Uint8Array(RECOVERY_BYTES)
  let bits = 0
  let value = 0
  let i = 0
  for (const c of s) {
    const v = B32.indexOf(c)
    if (v < 0) return null
    value = (value << 5) | v
    bits += 5
    if (bits >= 8) {
      out[i++] = (value >>> (bits - 8)) & 0xff
      bits -= 8
    }
    value &= (1 << bits) - 1
  }
  return out
}

// ---------------------------------------------------------------- key slots

async function passphraseKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
) {
  const material = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function recoveryWrappingKey(recovery: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const hkdf = await crypto.subtle.importKey('raw', recovery, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(0),
      info: enc.encode('gedankenbuch/e2e/recovery'),
    },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

const slotAad = (kind: string, keyId: string) => `gedankenbuch/e2e/slot/${kind}/${keyId}`

export async function createPassphraseSlot(
  keyring: Keyring,
  passphrase: string,
  iterations = PASSWORD_KDF_ITERATIONS,
): Promise<PassphraseSlot> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await passphraseKey(passphrase, salt, iterations)
  const wrapped = await seal(key, keyring.secret, slotAad('passphrase', keyring.keyId))
  return {
    kind: 'passphrase',
    kdf: 'PBKDF2-SHA256',
    salt: bytesToBase64(salt),
    iterations,
    wrapped: bytesToBase64(wrapped),
  }
}

export async function createRecoverySlot(
  keyring: Keyring,
  recoveryKey: string,
): Promise<RecoverySlot> {
  const bytes = parseRecoveryKey(recoveryKey)
  if (!bytes) throw new Error('Invalid recovery key')
  const key = await recoveryWrappingKey(bytes)
  const wrapped = await seal(key, keyring.secret, slotAad('recovery', keyring.keyId))
  return { kind: 'recovery', wrapped: bytesToBase64(wrapped) }
}

/** The reason sync gives when the server's diary is encrypted with other keys than this one. */
export const OTHER_ENCRYPTION = 'other_encryption'
/** The reason if the server's diary is encrypted, but its key slots aren't there. */
export const MISSING_ENCRYPTION = 'missing_encryption'

export function isEncryptionSettings(doc: unknown): doc is EncryptionSettings {
  const d = doc as Partial<EncryptionSettings> | null
  return !!d && d.v === 2 && typeof d.keyId === 'string' && Array.isArray(d.slots)
}

/**
 * Unlocks the diary secret with a passphrase or a recovery key. Input that
 * parses as a recovery key is tried against the recovery slot first. Returns
 * null when neither slot opens.
 */
export async function unlockKeyring(
  settings: EncryptionSettings,
  input: string,
): Promise<Keyring | null> {
  const recovery = parseRecoveryKey(input)
  const recoverySlot = settings.slots.find((s): s is RecoverySlot => s.kind === 'recovery')
  if (recovery && recoverySlot) {
    try {
      const key = await recoveryWrappingKey(recovery)
      const secret = await open(
        key,
        base64ToBytes(recoverySlot.wrapped),
        slotAad('recovery', settings.keyId),
      )
      return await deriveKeyring(settings.keyId, secret)
    } catch {
      // Not the recovery key; it may still be the passphrase.
    }
  }
  const pass = settings.slots.find((s): s is PassphraseSlot => s.kind === 'passphrase')
  if (pass) {
    try {
      const key = await passphraseKey(input, base64ToBytes(pass.salt), pass.iterations)
      const secret = await open(
        key,
        base64ToBytes(pass.wrapped),
        slotAad('passphrase', settings.keyId),
      )
      return await deriveKeyring(settings.keyId, secret)
    } catch {
      // Wrong passphrase
    }
  }
  return null
}

// ---------------------------------------------------------------- device copy

const deviceAad = (keyId: string) => `gedankenbuch/e2e/device/${keyId}`

/** Wraps the secret with a device PIN key, for `_local/config`. */
export async function wrapForDevice(keyring: Keyring, pinKey: CryptoKey): Promise<string> {
  const wrapped = await seal(pinKey, keyring.secret, deviceAad(keyring.keyId))
  return `${keyring.keyId}.${bytesToBase64(wrapped)}`
}

/**
 * Opens the device copy. Returns null if it belongs to another diary secret
 * (encryption was turned off and on again elsewhere) or the PIN key is wrong.
 */
export async function unwrapForDevice(
  stored: string,
  pinKey: CryptoKey,
  expectedKeyId: string,
): Promise<Keyring | null> {
  const dot = stored.indexOf('.')
  if (dot < 0) return null
  const keyId = stored.slice(0, dot)
  if (keyId !== expectedKeyId) return null
  try {
    const secret = await open(pinKey, base64ToBytes(stored.slice(dot + 1)), deviceAad(keyId))
    return await deriveKeyring(keyId, secret)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- entry data

const fieldsAad = (docId: string) => `gedankenbuch/e2e/v2/entry/${docId}`
const tagsAad = (docId: string) => `gedankenbuch/e2e/v2/tags/${docId}`
const journeyAad = (docId: string) => `gedankenbuch/e2e/v2/journey/${docId}`
const attNameAad = (docId: string) => `gedankenbuch/e2e/v2/attname/${docId}`
const JSON_AADS = { fields: fieldsAad, tags: tagsAad, journey: journeyAad }
const attDataAad = (docId: string, storedName: string) =>
  `gedankenbuch/e2e/v2/att/${docId}/${storedName}`

export function isEncryptedValue(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX)
}

export async function encryptJson(
  keyring: Keyring,
  docId: string,
  value: unknown,
  kind: keyof typeof JSON_AADS = 'fields',
): Promise<string> {
  const aad = JSON_AADS[kind](docId)
  const sealed = await seal(keyring.contentKey, enc.encode(JSON.stringify(value)), aad)
  return CIPHER_PREFIX + bytesToBase64(sealed)
}

export async function decryptJson<T>(
  keyring: Keyring,
  docId: string,
  data: string,
  kind: keyof typeof JSON_AADS = 'fields',
): Promise<T> {
  if (!isEncryptedValue(data)) throw new Error('Unsupported ciphertext format')
  const aad = JSON_AADS[kind](docId)
  const plain = await open(keyring.contentKey, base64ToBytes(data.slice(CIPHER_PREFIX.length)), aad)
  return JSON.parse(dec.decode(plain)) as T
}

/**
 * A deterministic token for a tag, so tag filters still run as database
 * queries. The server sees which entries share a tag, not the tag's name.
 */
export async function tagToken(keyring: Keyring, tag: string): Promise<string> {
  const mac = await crypto.subtle.sign('HMAC', keyring.tagKey, enc.encode(tag.normalize('NFC')))
  return TAG_TOKEN_PREFIX + toBase64Url(new Uint8Array(mac).subarray(0, 16))
}

export function isTagToken(tag: string): boolean {
  return tag.startsWith(TAG_TOKEN_PREFIX)
}

export function isEncryptedAttachmentName(name: string): boolean {
  return name.startsWith(ATTACHMENT_PREFIX)
}

/** Encrypts an attachment. The stored name hides the real name and type. */
export async function encryptAttachment(
  keyring: Keyring,
  docId: string,
  name: string,
  contentType: string,
  data: Blob,
): Promise<{ storedName: string; data: Blob }> {
  const meta = await seal(
    keyring.contentKey,
    enc.encode(JSON.stringify([name, contentType])),
    attNameAad(docId),
  )
  const storedName = ATTACHMENT_PREFIX + toBase64Url(meta)
  const body = await seal(
    keyring.contentKey,
    new Uint8Array(await data.arrayBuffer()),
    attDataAad(docId, storedName),
  )
  return { storedName, data: new Blob([body], { type: ENCRYPTED_ATTACHMENT_TYPE }) }
}

export async function decryptAttachmentName(
  keyring: Keyring,
  docId: string,
  storedName: string,
): Promise<{ name: string; contentType: string }> {
  const plain = await open(
    keyring.contentKey,
    fromBase64Url(storedName.slice(ATTACHMENT_PREFIX.length)),
    attNameAad(docId),
  )
  const [name, contentType] = JSON.parse(dec.decode(plain)) as [string, string]
  return { name, contentType }
}

export async function decryptAttachmentData(
  keyring: Keyring,
  docId: string,
  storedName: string,
  contentType: string,
  data: Blob,
): Promise<Blob> {
  const plain = await open(
    keyring.contentKey,
    new Uint8Array(await data.arrayBuffer()),
    attDataAad(docId, storedName),
  )
  return new Blob([plain], { type: contentType })
}
