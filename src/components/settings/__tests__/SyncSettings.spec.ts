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

  it('changes the server only when saving, with sync off in between', async () => {
    const config = useConfigStore()
    const steps: string[] = []
    vi.spyOn(config, 'disableSync').mockImplementation(async () => void steps.push('off'))
    vi.spyOn(config, 'saveRemoteUrl').mockImplementation(async (url) => void steps.push(url))
    vi.spyOn(config, 'saveRemoteCredentials').mockImplementation(
      async (name, password) => void steps.push(`${name}:${password}`),
    )
    vi.spyOn(config, 'enableSync').mockImplementation(async () => void steps.push('on'))

    const wrapper = shallowMount(SyncSettings)
    await wrapper.find('[data-test="change-server"]').trigger('click')
    await wrapper.find('[data-test="sync-setup-fields"] input').setValue('https://new.example.com')
    expect(steps).toEqual([])
    await wrapper.find('[data-test="save-and-sync"]').trigger('click')
    await flushPromises()
    expect(steps).toEqual(['off', 'https://new.example.com', 'sam:secret', 'on'])
    expect(wrapper.find('[data-test="sync-setup-fields"]').exists()).toBe(false)
  })
})
