import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import db from '@/services/db'
import { settle } from '@/stores/__tests__/settle'
import type { Entry } from '@/types'
import EncryptionSettings from '../EncryptionSettings.vue'
import { answerPinRequest, pinRequest } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import { useEntriesStore } from '@/stores/entries'
import { useConfigStore } from '@/stores/config'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/passkeys', () => ({
  isPasskeySupported: vi.fn().mockResolvedValue(false),
  registerPasskey: vi.fn(),
  unlockPinWithPasskey: vi.fn(),
}))

const confirmMock = vi.fn()
vi.mock('@/stores/dialog', () => ({
  useDialogStore: () => ({ alert: alertMock, confirmDialog: confirmMock }),
}))

const alertMock = vi.hoisted(() => vi.fn())
type Vm = { handleDisable: () => Promise<void> }

/** Answers the question for the PIN once it comes up. */
async function answerPin(confirmed: boolean) {
  await vi.waitFor(() => expect(pinRequest.value).not.toBeNull())
  answerPinRequest(confirmed)
}

describe('EncryptionSettings', () => {
  let entries: ReturnType<typeof useEntriesStore>

  beforeEach(async () => {
    await db.reset()
    setActivePinia(createPinia())
    entries = useEntriesStore()
  }, 90000)

  afterEach(async () => {
    await settle(entries)
  })

  const open = () =>
    mount(EncryptionSettings, { global: { stubs: { RouterLink: RouterLinkStub, teleport: true } } })
  type Wrapper = ReturnType<typeof open>
  const start = (wrapper: Wrapper) => wrapper.get('[data-test="encryption-start"]').trigger('click')
  async function enter(wrapper: Wrapper, passphrase: string) {
    for (const input of wrapper.findAll('input[autocomplete=new-password]'))
      await input.setValue(passphrase)
    await wrapper.get('form').trigger('submit')
  }

  it('sets a PIN first, without locking, and asks for it no second time', async () => {
    const lock = useLockStore()
    await lock.load()
    const wrapper = open()
    await flushPromises()
    await start(wrapper)
    expect(wrapper.text()).toContain('Set a PIN')
    await wrapper.get('[data-test="pin-setup-new"]').setValue('1234')
    await wrapper.get('[data-test="pin-setup-confirm"]').setValue('1234')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(lock.hasPin).toBe(true), 5000)
    await flushPromises()
    expect(lock.locked).toBe(false)

    // Cancel is possible again once the PIN is stored
    await vi.waitFor(
      () => expect(wrapper.get('form [type=button]').attributes('disabled')).toBeUndefined(),
      5000,
    )
    await enter(wrapper, 'a long enough passphrase')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="recovery-key"]').exists()).toBe(true), 5000)
    expect(pinRequest.value).toBeNull()
    // The device's copy of the key is protected by the new PIN
    lock.lock()
    await lock.unlock('1234')
    expect(lock.keyring).not.toBeNull()
  }, 30000)

  it('offers no new key while the diary may be encrypted already', async () => {
    const lock = useLockStore()
    await lock.load()
    lock.hasPin = true
    const config = useConfigStore()
    config.syncEnabled = true
    config.syncStatus = 'offline'
    const wrapper = open()
    await flushPromises()
    expect(wrapper.find('[data-test="encryption-waits-for-sync"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Turn on encryption')

    config.syncStatus = 'paused'
    await flushPromises()
    expect(wrapper.text()).toContain('Turn on encryption')

    await db.replaceEntryDoc({ _id: 'entries/x', timestamp: 1, isEncrypted: true } as Entry)
    config.syncStatus = 'connected'
    await vi.waitFor(() =>
      expect(wrapper.find('[data-test="encryption-info-missing"]').exists()).toBe(true),
    )
    expect(wrapper.text()).not.toContain('Turn on encryption')
  }, 30000)

  it('shows the recovery key once, encrypts entries, and turns off again', async () => {
    const lock = useLockStore()
    await lock.load()
    await lock.setPin('1234')
    await lock.unlock('1234')
    const entry = await entries.addEntry({ title: 'Private', content: 'text' })

    const wrapper = open()
    await flushPromises()
    const vm = wrapper.vm as unknown as Vm
    await start(wrapper)

    await enter(wrapper, 'short')
    expect(pinRequest.value).toBeNull()

    await enter(wrapper, 'a long enough passphrase')
    await answerPin(false)
    await flushPromises()
    expect(lock.encryptionEnabled).toBe(false)
    await enter(wrapper, 'a long enough passphrase')
    await answerPin(true)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="recovery-key"]').exists()).toBe(true), 5000)
    await flushPromises()
    expect(lock.encryptionEnabled).toBe(true)
    const shown = wrapper.get('[data-testid="recovery-key"]').text()
    expect(shown).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/)

    // The key is shown only once, so a stray click beside the window keeps it
    expect(wrapper.find('[aria-label="Close"]').exists()).toBe(false)
    await wrapper.get('.fixed.inset-0').trigger('click')
    expect(wrapper.find('[data-testid="recovery-key"]').exists()).toBe(true)

    // The entry is encrypted only after the user confirms the key is saved
    expect((await db.getEntry(entry!._id)).isEncrypted).toBeFalsy()
    await wrapper.get('input[type="checkbox"]').setValue(true)
    await wrapper.get('[data-test="recovery-done"]').trigger('click')
    await vi.waitFor(async () => expect((await db.getEntry(entry!._id)).isEncrypted).toBe(true))
    // Encryption still compacts and reloads after the entry itself is written
    await vi.waitFor(() => expect(wrapper.text()).toContain('All entries are encrypted.'), 10000)
    expect(wrapper.find('[data-testid="recovery-key"]').exists()).toBe(false)

    confirmMock.mockResolvedValue(true)
    lock.setEntriesUnlocked(true) // asks all the same
    const config = useConfigStore()
    config.syncEnabled = true
    await vm.handleDisable()
    expect(alertMock).toHaveBeenCalledOnce()
    config.syncEnabled = false
    let done = vm.handleDisable()
    await answerPin(false)
    await done
    expect(lock.encryptionEnabled).toBe(true)
    done = vm.handleDisable()
    await answerPin(true)
    await done
    await flushPromises()
    expect(lock.encryptionEnabled).toBe(false)
    const doc = await db.getEntry(entry!._id)
    expect(doc.isEncrypted).toBeUndefined()
    expect(doc.title).toBe('Private')
  }, 90000)
})
