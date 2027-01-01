/**
 * PIN lock key derivation.
 *
 * A PIN is stretched with salted PBKDF2-SHA256, then split with HKDF into two
 * independent values: a verifier that is stored to check the PIN, and a
 * non-extractable AES-GCM key that wraps local secrets (sync credentials and
 * the device copy of the diary encryption secret, see e2e.ts). Knowing the stored verifier does
 * not reveal the encryption key.
 */
export const PIN_KDF_ITERATIONS = 600_000
export const PASSWORD_KDF_ITERATIONS = 600_000

export type PinRecord =
  | {
      /** Unsalted SHA-256 hash from before v2. Upgraded on the next unlock. */
      v: 1
      legacyHash: string
    }
  | {
      v: 2
      salt: string
      iterations: number
      verifier: string
    }

export type PinSecrets = { verifier: string; key: CryptoKey }

function bytesToBase64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

function base64ToBytes(str: string): Uint8Array<ArrayBuffer> {
  const bin = atob(str)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export async function derivePinSecrets(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<PinSecrets> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const stretched = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    256,
  )
  const hkdfKey = await crypto.subtle.importKey('raw', stretched, 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ])
  const empty = new Uint8Array(0)
  const enc = new TextEncoder()
  const verifierBits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: empty, info: enc.encode('gedankenbuch/pin/verifier') },
    hkdfKey,
    256,
  )
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: empty, info: enc.encode('gedankenbuch/pin/key') },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return { verifier: bytesToBase64(new Uint8Array(verifierBits)), key }
}

/** Creates a new v2 PIN record with a fresh random salt. */
export async function createPinRecord(
  pin: string,
): Promise<{ record: Extract<PinRecord, { v: 2 }>; key: CryptoKey }> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const { verifier, key } = await derivePinSecrets(pin, salt, PIN_KDF_ITERATIONS)
  return {
    record: { v: 2, salt: bytesToBase64(salt), iterations: PIN_KDF_ITERATIONS, verifier },
    key,
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Checks a PIN against a stored record. Returns the PIN encryption key on
 * success, or null if the PIN is wrong. For a v1 record the returned key is
 * the legacy key, which callers must use only to migrate to v2.
 */
export async function verifyPin(pin: string, record: PinRecord): Promise<CryptoKey | null> {
  if (record.v === 1) {
    if (!constantTimeEqual(await legacyPinHash(pin), record.legacyHash)) return null
    return deriveLegacyPinKey(pin)
  }
  const { verifier, key } = await derivePinSecrets(
    pin,
    base64ToBytes(record.salt),
    record.iterations,
  )
  return constantTimeEqual(verifier, record.verifier) ? key : null
}

/** Pre-v2 PIN hash: unsalted SHA-256. Only used to migrate old setups. */
export async function legacyPinHash(pin: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin))
  return bytesToBase64(new Uint8Array(hash))
}

/** Pre-v2 PIN key: the same SHA-256 bytes used as an AES key. Migration only. */
export async function deriveLegacyPinKey(pin: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin))
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encrypt(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(text)
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
  const result = new Uint8Array(iv.byteLength + cipher.byteLength)
  result.set(iv, 0)
  result.set(new Uint8Array(cipher), iv.byteLength)
  return bytesToBase64(result)
}

export async function decrypt(key: CryptoKey, data: string): Promise<string> {
  const bytes = base64ToBytes(data)
  const iv = bytes.slice(0, 12)
  const cipher = bytes.slice(12)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher)
  return new TextDecoder().decode(plain)
}
