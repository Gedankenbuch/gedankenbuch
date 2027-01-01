import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import { useLockStore } from '@/stores/lock'
import { editSession } from '@/utils/editSession'
import LockedVisibleNotice from '../LockedVisibleNotice.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

describe('LockedVisibleNotice', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('covers locked entries again, unless an edit is to be kept', async () => {
    const lock = useLockStore()
    lock.entriesUnlocked = true
    const wrapper = mount(LockedVisibleNotice, { global: { plugins: [i18n] } })
    const leave = vi.spyOn(editSession, 'leave').mockResolvedValueOnce(false)
    await wrapper.trigger('click')
    await flushPromises()
    expect(lock.entriesUnlocked).toBe(true)

    leave.mockResolvedValueOnce(true)
    await wrapper.trigger('click')
    await flushPromises()
    expect(lock.entriesUnlocked).toBe(false)
  })
})
