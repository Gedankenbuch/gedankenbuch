import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'
import SyncSettings from '../SyncSettings.vue'

describe('SyncSettings', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useLockStore().hasPin = true
    useConfigStore().$patch({
      syncEnabled: true,
      remoteUrl: 'https://old.example.com/diary',
      remoteUsername: 'sam',
      remotePassword: 'secret',
    })
  })

  it('shows server and username, and the fields only on request', async () => {
    const wrapper = shallowMount(SyncSettings)
    const text = wrapper.find('[data-test="sync-server"]').text()
    expect(text).toContain('https://old.example.com/diary')
    expect(text).toContain('sam')
    expect(wrapper.find('[data-test="sync-setup-fields"]').exists()).toBe(false)
  })

  it('changes the server only when saving, and keeps the fields if that fails', async () => {
    const change = vi.spyOn(useConfigStore(), 'changeSync').mockRejectedValueOnce(new Error('no'))
    const wrapper = shallowMount(SyncSettings)
    await wrapper.find('[data-test="change-server"]').trigger('click')
    await wrapper.find('[data-test="sync-setup-fields"] input').setValue('https://new.example.com')
    expect(change).not.toHaveBeenCalled()
    await wrapper.find('[data-test="save-and-sync"]').trigger('click')
    await flushPromises()
    expect(change).toHaveBeenCalledWith({
      url: 'https://new.example.com',
      username: 'sam',
      password: 'secret',
    })
    expect(wrapper.find('[data-test="change-problem"]').text()).toBe('no')

    change.mockResolvedValueOnce(true)
    await wrapper.find('[data-test="save-and-sync"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="sync-setup-fields"]').exists()).toBe(false)
  })

  it.each([
    ['disabled', 'Off'],
    ['paused', 'Up to date'],
    ['auth failed', 'Login refused'],
  ])('names the state "%s" in plain words', (syncStatus, text) => {
    useConfigStore().$patch({ syncStatus })
    expect(shallowMount(SyncSettings).find('[data-test="sync-state"]').text()).toBe(text)
  })
})
