import { beforeAll, expect, it } from 'vitest'
import {
  BackupFormatError,
  BackupPasswordError,
  BackupVersionError,
  BackupWriter,
  BlobSink,
  backupEncryption,
  readBackup,
} from '../backup'
import {
  createPassphraseSlot,
  createRecoverySlot,
  generateKeyring,
  generateRecoveryKey,
  type EncryptionSettings,
  type Keyring,
} from '../e2e'
import type { Entry } from '@/types'
import { OLD_BACKUP_PASSWORD, oldBackup } from './oldBackup'

const PASSPHRASE = 'correct horse battery staple'
const recoveryKey = generateRecoveryKey()
let keyring: Keyring
let settings: EncryptionSettings

beforeAll(async () => {
  keyring = await generateKeyring()
  settings = {
    v: 2,
    keyId: keyring.keyId,
    slots: [
      await createPassphraseSlot(keyring, PASSPHRASE, 1000),
      await createRecoverySlot(keyring, recoveryKey),
    ],
  }
})

async function sample() {
  const sink = new BlobSink()
  const writer = await BackupWriter.create(sink, keyring, settings)
  await writer.addEntry({ _id: 'entries/1', title: 'Hello' } as Entry, [])
  await writer.finish()
  return new Uint8Array(await sink.result().arrayBuffer())
}
const text = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes)
const none = async () => {}

it('notes which version wrote it, and nothing readable of the diary', async () => {
  const written = text(await sample())
  expect(written).toContain(`"app":${JSON.stringify(__APP_VERSION__)}`)
  expect(written).toContain('"created":"20')
  expect(written).not.toContain('Hello')
})

it('opens with the diary, its passphrase or its recovery key, and nothing else', async () => {
  const file = new Blob([await sample()])
  for (const secret of [keyring, PASSPHRASE, recoveryKey]) {
    expect(await readBackup(file, secret, none)).toBe(1)
  }
  for (const secret of [await generateKeyring(), 'another passphrase', generateRecoveryKey()]) {
    await expect(readBackup(file, secret, none)).rejects.toBeInstanceOf(BackupPasswordError)
  }
  expect(await backupEncryption(file)).toEqual(settings)
})

it('uses a key of its own for each file', async () => {
  const [a, b] = [await sample(), await sample()]
  const start = (bytes: Uint8Array) => 12 + new DataView(bytes.buffer).getUint32(8)
  const mixed = new Blob([a.slice(0, start(a)), b.slice(start(b))])
  await expect(readBackup(mixed, keyring, none)).rejects.toBeInstanceOf(BackupFormatError)
})

it('still reads backups that have a password of their own', async () => {
  const read: Entry[] = []
  const file = oldBackup()
  expect(await backupEncryption(file)).toBeNull()
  await readBackup(file, OLD_BACKUP_PASSWORD, async (entry) => void read.push(entry))
  expect(read).toMatchObject([{ title: 'Geheimnis', tags: ['urlaub'] }])
  expect(read[0]!._attachments!['voice.webm']!.data!).toHaveProperty('size', 3)
  for (const secret of ['wrong password', keyring]) {
    await expect(readBackup(file, secret, none)).rejects.toBeInstanceOf(BackupPasswordError)
  }
})

it('tells a newer format from a damaged file', async () => {
  const bytes = await sample()
  bytes[text(bytes).indexOf('"v":3') + 4] = '4'.charCodeAt(0)
  await expect(readBackup(new Blob([bytes]), keyring, none)).rejects.toBeInstanceOf(
    BackupVersionError,
  )
})
