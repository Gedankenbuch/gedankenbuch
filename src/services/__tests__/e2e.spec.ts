import { describe, it, expect, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import {
  createPassphraseSlot,
  createRecoverySlot,
  decryptAttachmentData,
  decryptAttachmentName,
  decryptJson,
  encryptAttachment,
  encryptJson,
  generateKeyring,
  generateRecoveryKey,
  parseRecoveryKey,
  tagToken,
  unlockKeyring,
  unwrapForDevice,
  wrapForDevice,
  type EncryptionSettings,
  type Keyring,
} from '../e2e'
import { createPinRecord } from '../crypto'

vi.stubGlobal('crypto', webcrypto as unknown as Crypto)

// Few iterations keep the tests fast; the real count is checked separately.
const FAST = 1000

async function setup(): Promise<{
  keyring: Keyring
  settings: EncryptionSettings
  recovery: string
}> {
  const keyring = await generateKeyring()
  const recovery = generateRecoveryKey()
  const settings: EncryptionSettings = {
    v: 2,
    keyId: keyring.keyId,
    slots: [
      await createPassphraseSlot(keyring, 'correct horse battery', FAST),
      await createRecoverySlot(keyring, recovery),
    ],
  }
  return { keyring, settings, recovery }
}

async function sameKeys(a: Keyring, b: Keyring) {
  const c = await encryptJson(a, 'entries/x', { hello: 'world' })
  return (await decryptJson(b, 'entries/x', c)) as unknown
}

describe('e2e recovery key', () => {
  it('has 8 groups of 4 Crockford base32 characters and parses back', () => {
    const key = generateRecoveryKey()
    expect(key).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(parseRecoveryKey(key)).toHaveLength(20)
    expect(generateRecoveryKey()).not.toBe(key)
  })

  it('accepts lower case, spaces and look-alike letters', () => {
    const key = generateRecoveryKey()
    const typed = key.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l')
    expect(parseRecoveryKey(typed)).toEqual(parseRecoveryKey(key))
  })

  it('rejects input that cannot be a recovery key', () => {
    expect(parseRecoveryKey('correct horse battery')).toBeNull()
    expect(parseRecoveryKey('ABCD')).toBeNull()
    expect(parseRecoveryKey('U'.repeat(32))).toBeNull()
  })
})

describe('e2e key slots', () => {
  it('unlocks with the passphrase or the recovery key, and nothing else', async () => {
    const { keyring, settings, recovery } = await setup()
    const viaPass = await unlockKeyring(settings, 'correct horse battery')
    const viaRecovery = await unlockKeyring(settings, recovery.toLowerCase())
    expect(viaPass).not.toBeNull()
    expect(viaRecovery).not.toBeNull()
    expect(await sameKeys(keyring, viaPass!)).toEqual({ hello: 'world' })
    expect(await sameKeys(keyring, viaRecovery!)).toEqual({ hello: 'world' })
    expect(await unlockKeyring(settings, 'wrong passphrase')).toBeNull()
    expect(await unlockKeyring(settings, generateRecoveryKey())).toBeNull()
  })

  it('uses 600k PBKDF2 iterations by default and holds no secret in the clear', async () => {
    const keyring = await generateKeyring()
    const slot = await createPassphraseSlot(keyring, 'pass phrase here')
    expect(slot.iterations).toBe(600_000)
    const json = JSON.stringify(slot)
    expect(json).not.toContain(btoa(String.fromCharCode(...keyring.secret)))
  })

  it('binds slots to the key id', async () => {
    const { settings } = await setup()
    expect(await unlockKeyring({ ...settings, keyId: 'other' }, 'correct horse battery')).toBeNull()
  })
})

describe('e2e device copy', () => {
  it('round-trips with the PIN key and refuses another key id or PIN', async () => {
    const { keyring } = await setup()
    const { key: pinKey } = await createPinRecord('1234')
    const { key: otherPin } = await createPinRecord('9999')
    const stored = await wrapForDevice(keyring, pinKey)
    const back = await unwrapForDevice(stored, pinKey, keyring.keyId)
    expect(await sameKeys(keyring, back!)).toEqual({ hello: 'world' })
    expect(await unwrapForDevice(stored, pinKey, 'another-key')).toBeNull()
    expect(await unwrapForDevice(stored, otherPin, keyring.keyId)).toBeNull()
    expect(await unwrapForDevice('garbage', pinKey, keyring.keyId)).toBeNull()
  })
})

describe('e2e entry data', () => {
  it('uses a fresh IV for each encryption', async () => {
    const { keyring } = await setup()
    const a = await encryptJson(keyring, 'entries/a', 'same')
    const b = await encryptJson(keyring, 'entries/a', 'same')
    expect(a).not.toBe(b)
    expect(a.startsWith('v2:')).toBe(true)
  })

  it('refuses ciphertext moved to another entry or field', async () => {
    const { keyring } = await setup()
    const c = await encryptJson(keyring, 'entries/a', { title: 't' })
    await expect(decryptJson(keyring, 'entries/b', c)).rejects.toThrow()
    await expect(decryptJson(keyring, 'entries/a', c, 'tags')).rejects.toThrow()
  })

  it('refuses ciphertext from another diary key', async () => {
    const { keyring } = await setup()
    const { keyring: other } = await setup()
    const c = await encryptJson(keyring, 'entries/a', 'x')
    await expect(decryptJson(other, 'entries/a', c)).rejects.toThrow()
  })

  it('handles large entries', async () => {
    const { keyring } = await setup()
    const big = 'x'.repeat(3_000_000)
    const c = await encryptJson(keyring, 'entries/a', big)
    expect(await decryptJson(keyring, 'entries/a', c)).toBe(big)
  })

  it('makes tag tokens that are stable per diary and hide the name', async () => {
    const { keyring } = await setup()
    const { keyring: other } = await setup()
    const t1 = await tagToken(keyring, 'Urlaub')
    expect(await tagToken(keyring, 'Urlaub')).toBe(t1)
    expect(await tagToken(keyring, 'urlaub')).not.toBe(t1)
    expect(await tagToken(other, 'Urlaub')).not.toBe(t1)
    expect(t1).not.toContain('Urlaub')
  })
})

describe('e2e attachments', () => {
  it('hides name and type and round-trips the bytes', async () => {
    const { keyring } = await setup()
    const bytes = new Uint8Array([1, 2, 3, 4, 5])
    const sealed = await encryptAttachment(
      keyring,
      'entries/a',
      'holiday.jpg',
      'image/jpeg',
      new Blob([bytes]),
    )
    expect(sealed.storedName.startsWith('e2:')).toBe(true)
    expect(sealed.storedName).not.toContain('holiday')
    expect(sealed.data.type).toBe('application/octet-stream')
    expect(await decryptAttachmentName(keyring, 'entries/a', sealed.storedName)).toEqual({
      name: 'holiday.jpg',
      contentType: 'image/jpeg',
    })
    const plain = await decryptAttachmentData(
      keyring,
      'entries/a',
      sealed.storedName,
      'image/jpeg',
      sealed.data,
    )
    expect(plain.type).toBe('image/jpeg')
    expect(new Uint8Array(await plain.arrayBuffer())).toEqual(bytes)
  })

  it('refuses attachment bodies swapped between attachments or entries', async () => {
    const { keyring } = await setup()
    const a = await encryptAttachment(keyring, 'entries/a', 'a.txt', 'text/plain', new Blob(['a']))
    const b = await encryptAttachment(keyring, 'entries/a', 'b.txt', 'text/plain', new Blob(['b']))
    await expect(
      decryptAttachmentData(keyring, 'entries/a', a.storedName, 'text/plain', b.data),
    ).rejects.toThrow()
    await expect(decryptAttachmentName(keyring, 'entries/b', a.storedName)).rejects.toThrow()
  })
})
