import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as notice from '@/composables/useFirstUseNotice'
import db from '@/services/db'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import { overlayStack } from '@/utils/overlayStack'
import AppSetup from '../AppSetup.vue'

const push = vi.hoisted(() => vi.fn())
vi.mock(import('vue-router'), async (original) => ({
  ...(await original()),
  useRouter: () => ({ push }) as never,
}))
const removeDemoDiary = vi.hoisted(() => vi.fn())
vi.mock('@/services/demoDiary', () => ({ removeDemoDiary, hasChangedSamples: async () => true }))
const home = { latitude: 47.07, longitude: 15.44, address: 'Hauptplatz, Graz' }
vi.mock('@/utils/getDeviceLocation', () => ({ getDeviceLocation: async () => home }))

const persist = vi.fn()

describe('AppSetup', () => {
  let wrapper: ReturnType<typeof mountSetup>
  const mountSetup = () =>
    mount(AppSetup, {
      global: {
        stubs: {
          EncryptionSetup: { template: '<div><slot /></div>' },
          BackupSettings: { template: '<div><slot /></div>' },
          RouterLink: RouterLinkStub,
        },
      },
    })
  const step = () => wrapper.get('[data-test="app-setup"]').attributes('data-step')
  const click = async (name: string) => {
    await wrapper.get(`[data-test="setup-${name}"]`).trigger('click')
    await flushPromises()
  }
  async function start() {
    wrapper = mountSetup()
    await flushPromises()
  }

  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    await db.reset()
    notice.passedSteps.value = []
    notice.setupDone.value = false
    notice.trialEnded.value = false
    notice.confirmNotice()
    notice.startSetup()
    persist.mockReset().mockResolvedValue(true)
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {},
      storage: { persist, persisted: async () => false },
    })
  })
  afterEach(() => {
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  it('goes from the own page to the summary, without a word on storage that is safe', async () => {
    await start()
    // Both are turned on
    expect(
      wrapper.findAll<HTMLInputElement>('.toggle-checkbox').map((i) => i.element.checked),
    ).toEqual([true, true])
    await wrapper.get('[data-test="setup-next"]').trigger('click')
    await vi.waitFor(() => expect(step()).toBe('about'))
    await wrapper.get('[data-test="setup-name"]').setValue(' Lena ')
    await wrapper.get('[data-test="date-year"]').setValue('1984')
    await click('locate')
    expect(wrapper.get('[data-test="setup-place"]').text()).toBe('Hauptplatz, Graz')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(step()).toBe('pin'))
    expect(usePagesStore().me).toMatchObject({ title: 'Lena', born: '1984' })
    expect(useConfigStore().savedPlaces).toMatchObject([{ label: 'Home', location: home }])

    await wrapper.get('[data-test="pin-setup-new"]').setValue('1234')
    await wrapper.get('[data-test="pin-setup-confirm"]').setValue('1234')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(step()).toBe('encryption'), 5000)
    expect(useLockStore().locked).toBe(false)

    for (const id of ['encryption', 'copy']) {
      expect(step()).toBe(id)
      await click('skip')
      await click('risk-confirm')
    }
    const summary = wrapper.findAll('[data-test="setup-summary"] li')
    expect(summary.map((li) => li.attributes('data-state'))).toEqual(['ok', 'open', 'open', 'ok'])
    await click('finish')
    expect(notice.diaryOpen.value).toBe(true)
    expect(wrapper.emitted('opened')).toHaveLength(1)
  })

  it('names the consequence before the PIN is skipped', async () => {
    notice.passStep('maps')
    notice.passStep('about')
    notice.passStep('storage')
    await start()
    await wrapper.get('form [type=button]').trigger('click')
    expect(step()).toBe('pin')
    expect(wrapper.get('[data-test="setup-risk"]').text()).toContain('anyone who uses this device')
    await click('risk-confirm')
    expect(step()).toBe('encryption')
  })

  it('shows what helps when the browser refuses, and goes on once it agrees', async () => {
    persist.mockResolvedValue(false)
    notice.passStep('maps')
    notice.passStep('about')
    vi.stubGlobal('navigator', { ...navigator, userAgentData: {} })
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: async () => 'granted',
    })
    await start()
    expect(step()).toBe('storage')
    await click('persist')
    expect(wrapper.text()).toContain("still hasn't agreed")
    persist.mockResolvedValue(true)
    await click('storage-notifications')
    expect(step()).toBe('pin')
  })

  it('lets Firefox ask only after a click', async () => {
    notice.passStep('maps')
    notice.passStep('about')
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Gecko/20100101 Firefox/150.0' })
    await start()
    expect(step()).toBe('storage')
    expect(persist).not.toHaveBeenCalled()
    await click('persist')
    expect(step()).toBe('pin')
  })

  it('offers to delete the samples first', async () => {
    notice.rememberSample('entries/a', 0)
    await start()
    expect(step()).toBe('samples')
    await wrapper.get('[data-test="setup-samples-changed"]').setValue(true)
    await click('samples')
    await vi.waitFor(() => expect(step()).toBe('maps'))
    expect(removeDemoDiary).toHaveBeenCalledWith({ 'entries/a': 0 }, true)
  })

  it('goes on as a trial if it is left, and is finished once the summary shows', async () => {
    await start()
    await click('leave')
    expect(notice.setupDone.value).toBe(false)
    expect(notice.trialStarted.value).toBe(true)
    wrapper.unmount()

    notice.startSetup()
    for (const id of ['maps', 'about', 'storage', 'pin', 'encryption', 'copy']) notice.passStep(id)
    await start()
    await overlayStack.close('app-setup')
    await flushPromises()
    expect(notice.setupDone.value).toBe(true)
  })

  it('can be left until the trial has ended', async () => {
    await start()
    await click('leave')
    expect(notice.diaryOpen.value).toBe(true)
    wrapper.unmount()
    notice.trialEnded.value = true
    await start()
    expect(wrapper.find('[data-test="setup-leave"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="setup-returned"]').exists()).toBe(true)
  })

  it('shows the summary before it goes on to sync', async () => {
    for (const id of ['maps', 'about', 'storage', 'pin', 'encryption']) notice.passStep(id)
    await start()
    await click('sync')
    expect(step()).toBe('done')
    expect(push).not.toHaveBeenCalled()
    await click('finish')
    expect(push).toHaveBeenCalledWith({ name: 'settings', query: { tab: 'sync' } })
    expect(notice.setupDone.value).toBe(true)
  })
})
