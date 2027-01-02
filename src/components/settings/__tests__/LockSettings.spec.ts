import { beforeEach, describe, expect, it } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLockStore } from '@/stores/lock'
import LockSettings from '../LockSettings.vue'

describe('turning protection off', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    { pin: false, encrypted: false },
    { pin: true, encrypted: false },
    { pin: false, encrypted: true },
    { pin: true, encrypted: true },
  ])('offers what is on: %o', ({ pin, encrypted }) => {
    useLockStore().$patch((lock) => {
      lock.hasPin = pin
      lock.encryptionEnabled = encrypted
      if (encrypted) lock.keyring = {} as typeof lock.keyring
    })
    const wrapper = shallowMount(LockSettings)
    expect(wrapper.find('[data-test="remove-pin"]').exists()).toBe(pin)
    expect(wrapper.find('[data-test="turn-off-encryption"]').exists()).toBe(encrypted)
  })
})
