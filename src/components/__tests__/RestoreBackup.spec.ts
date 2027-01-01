/** Restoring against the real (in-memory) PouchDB. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import db from '@/services/db'
import { BlobSink } from '@/services/backup'
import { OLD_BACKUP_PASSWORD, oldBackup } from '@/services/__tests__/oldBackup'
import { settle } from '@/stores/__tests__/settle'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import RestoreBackup from '../RestoreBackup.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({ isPasskeySupported: vi.fn().mockResolvedValue(false) }))

const PASSPHRASE = 'correct horse battery staple'
let lock: ReturnType<typeof useLockStore>
let entries: ReturnType<typeof useEntriesStore>

async function emptyDiary() {
  await settle(entries)
  await db.reset()
  setActivePinia(createPinia())
  lock = useLockStore()
  entries = useEntriesStore()
  await lock.load()
}
async function encrypt(passphrase: string) {
  await lock.setPin('1234', { lock: false })
  return lock.enableEncryption(passphrase)
}
async function makeBackup() {
  await entries.addEntry({ title: 'Moved', content: 'text' })
  const sink = new BlobSink()
  await entries.exportBackup(sink)
  return sink.result()
}
async function choose(file: Blob) {
  const wrapper = mount(RestoreBackup, { global: { stubs: { teleport: true } } })
  const input = wrapper.get('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [new File([file], 'a.gdbackup')] })
  await input.trigger('change')
  await vi.waitFor(() => expect(wrapper.text()).toMatch(/ for \{name\}|Set a PIN|entries restored/), 5000)
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof choose>>
async function enter(wrapper: Wrapper, secret: string) {
  await wrapper.get('input[autocomplete=current-password]').setValue(secret)
  await wrapper.get('form').trigger('submit')
}
const says = (wrapper: Wrapper, text: string) =>
  vi.waitFor(() => expect(wrapper.get('[role=status], [role=alert]').text()).toContain(text), 10000)

beforeEach(emptyDiary, 90000)
afterEach(() => settle(entries))

it('takes over the key on a new device, after a PIN', async () => {
  const recoveryKey = await encrypt(PASSPHRASE)
  const file = await makeBackup()
  const { keyId } = lock.keyring!
  await emptyDiary()
  await entries.addEntry({ title: 'Written before', content: 'text' })

  const wrapper = await choose(file)
  await wrapper.get('[data-test=pin-setup-new]').setValue('5678')
  await wrapper.get('[data-test=pin-setup-confirm]').setValue('5678')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(lock.hasPin).toBe(true), 5000)
  await vi.waitFor(
    () => expect(wrapper.get('form input').attributes('disabled')).toBeUndefined(),
    5000,
  )

  await enter(wrapper, 'not the passphrase')
  await says(wrapper, "doesn't match")
  expect(lock.encryptionEnabled).toBe(false)
  await enter(wrapper, PASSPHRASE)
  await says(wrapper, 'entries restored')
  expect(entries.entries.length).toBeGreaterThan(0)

  expect(await db.listEntryIds()).toHaveLength(2)
  expect(lock.keyring!.keyId).toBe(keyId)
  expect(await entries.countUnencryptedEntries()).toBe(0)
  lock.lock()
  await lock.unlock('5678')
  expect(lock.keyring!.keyId).toBe(keyId)
  expect(await lock.unlockEncryption(recoveryKey)).toBe(true)
}, 90000)

it('changes nothing if the file is damaged at its start', async () => {
  await encrypt(PASSPHRASE)
  const bytes = new Uint8Array(await (await makeBackup()).arrayBuffer())
  bytes[12 + new DataView(bytes.buffer).getUint32(8) + 40]! ^= 1
  await emptyDiary()
  await lock.setPin('5678', { lock: false })
  const wrapper = await choose(new Blob([bytes]))
  await enter(wrapper, PASSPHRASE)
  await says(wrapper, 'damaged')
  expect(lock.encryptionEnabled).toBe(false)
}, 90000)

it('asks nothing for a backup of the same diary, and keeps the key of another', async () => {
  await encrypt(PASSPHRASE)
  const file = await makeBackup()
  await says(await choose(file), 'already present')

  await emptyDiary()
  await encrypt('another passphrase here')
  const { keyId } = lock.keyring!
  const wrapper = await choose(file)
  await enter(wrapper, PASSPHRASE)
  await says(wrapper, 'entries restored')
  expect(entries.entries.length).toBeGreaterThan(0)
  expect(lock.keyring!.keyId).toBe(keyId)
  expect(await entries.countUnencryptedEntries()).toBe(0)
}, 90000)

it('opens an older backup with its password, and leaves encryption as it is', async () => {
  const wrapper = await choose(oldBackup())
  await enter(wrapper, 'wrong password!')
  await says(wrapper, 'Wrong backup password')
  await enter(wrapper, OLD_BACKUP_PASSWORD)
  await says(wrapper, 'entries restored')
  expect(entries.entries.length).toBeGreaterThan(0)
  expect(lock.encryptionEnabled).toBe(false)
}, 90000)
