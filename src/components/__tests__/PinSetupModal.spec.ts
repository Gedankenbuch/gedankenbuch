import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PinSetupModal from '../PinSetupModal.vue'
import { pinSetupOpen } from '@/composables/useLockDiary'

const lock = vi.hoisted(() => ({ lockTimeout: 10, setPin: vi.fn() }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => lock }))

const open = () => mount(PinSetupModal, { global: { stubs: { teleport: true } } })

async function fill(wrapper: ReturnType<typeof open>, pin: string, confirm: string) {
  await wrapper.find('[data-test="pin-setup-new"]').setValue(pin)
  await wrapper.find('[data-test="pin-setup-confirm"]').setValue(confirm)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('PinSetupModal', () => {
  beforeEach(() => {
    lock.setPin.mockReset().mockResolvedValue(undefined)
    pinSetupOpen.value = true
  })

  it('sets the PIN and closes', async () => {
    await fill(open(), '1234', '1234')
    expect(lock.setPin).toHaveBeenCalledExactlyOnceWith('1234', { lock: true })
    expect(pinSetupOpen.value).toBe(false)
  })

  it('closes even if locking removes the window first', async () => {
    const wrapper = open()
    lock.setPin.mockImplementation(async () => wrapper.unmount())
    await fill(wrapper, '1234', '1234')
    expect(pinSetupOpen.value).toBe(false)
  })

  it('sets nothing when the PINs differ', async () => {
    const wrapper = open()
    await fill(wrapper, '1234', '1243')
    expect(lock.setPin).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('stays open when the PIN could not be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    lock.setPin.mockRejectedValue(new Error('disk full'))
    const wrapper = open()
    await fill(wrapper, '1234', '1234')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(pinSetupOpen.value).toBe(true)
  })
})
