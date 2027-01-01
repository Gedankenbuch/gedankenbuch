import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  pinRequest,
  useConfirmPin,
  useConfirmSecurityChange,
  useShowLocked,
} from '@/composables/useConfirmPin'
import ConfirmPinModal from '../ConfirmPinModal.vue'

const lock = vi.hoisted(() => ({
  hasPin: true,
  entriesUnlocked: false,
  biometricCredentialId: null as string | null,
  checkPin: vi.fn(async (pin: string) => pin === '1234'),
  checkBiometrics: vi.fn(),
  setEntriesUnlocked: vi.fn(),
}))
vi.mock('@/stores/lock', () => ({ useLockStore: () => lock }))

const open = () => mount(ConfirmPinModal, { global: { stubs: { teleport: true } } })

async function enter(wrapper: ReturnType<typeof open>, pin: string) {
  await wrapper.get('[data-test=confirm-pin]').setValue(pin)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('asking for the PIN before locked entries show', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(lock, { hasPin: true, entriesUnlocked: false, biometricCredentialId: null })
    pinRequest.value = null
  })

  it('shows them after the right PIN only', async () => {
    const shown = useShowLocked()()
    const wrapper = open()
    await enter(wrapper, '9999')
    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    expect(lock.setEntriesUnlocked).not.toHaveBeenCalled()

    await enter(wrapper, '1234')
    await shown
    expect(lock.setEntriesUnlocked).toHaveBeenCalledExactlyOnceWith(true)
    expect(pinRequest.value).toBeNull()
  })

  it('does not ask without a PIN, or again while they are showing', async () => {
    lock.hasPin = false
    expect(await useConfirmPin()()).toBe(true)
    Object.assign(lock, { hasPin: true, entriesUnlocked: true })
    expect(await useConfirmPin()()).toBe(true)
    expect(pinRequest.value).toBeNull()
  })

  it('asks before a security setting changes, also while locked entries are showing', async () => {
    lock.entriesUnlocked = true
    const confirmed = useConfirmSecurityChange()()
    const wrapper = open()
    expect(wrapper.text()).toContain('change how your diary is protected')
    await enter(wrapper, '1234')
    expect(await confirmed).toBe(true)

    lock.hasPin = false
    expect(await useConfirmSecurityChange()()).toBe(true)
  })

  it('starts with the passkey and falls back to the PIN', async () => {
    lock.biometricCredentialId = 'id'
    lock.checkBiometrics.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const confirmed = useConfirmPin()()
    const wrapper = open()
    await flushPromises()
    expect(lock.checkBiometrics).toHaveBeenCalledTimes(1)
    expect(pinRequest.value).not.toBeNull()
    await wrapper.get('[data-test=confirm-passkey]').trigger('click')
    expect(await confirmed).toBe(true)
  })

  it('shows nothing when the diary locks while the PIN is being checked', async () => {
    let finish: (ok: boolean) => void
    lock.checkPin.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    const shown = useShowLocked()()
    const wrapper = open()
    await enter(wrapper, '1234')
    wrapper.unmount()
    finish!(true)
    await shown
    await flushPromises()
    expect(lock.setEntriesUnlocked).not.toHaveBeenCalled()
  })
})
