import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PermissionList from '../PermissionList.vue'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'

const states: Record<string, PermissionState> = {}
const query = vi.fn(async ({ name }: { name: string }) => {
  if (!states[name]) throw new TypeError(`${name} is not a valid permission`)
  return { state: states[name] }
})
const getUserMedia = vi.fn()

class FakeNotification {
  static permission = 'default'
  static requestPermission = vi.fn(async () => (FakeNotification.permission = 'granted'))
}

async function open() {
  const wrapper = mount(PermissionList, { global: { plugins: [i18n] } })
  await flushPromises()
  const row = (id: string) => wrapper.find(`[data-test="permission-${id}"]`)
  return { row, answer: (id: string) => row(id).attributes('data-answer') }
}

describe('PermissionList', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.keys(states).forEach((name) => delete states[name])
    query.mockClear()
    getUserMedia.mockReset()
    FakeNotification.permission = 'default'
    vi.stubGlobal('Notification', FakeNotification)
    vi.stubGlobal('navigator', {
      language: 'en',
      permissions: { query },
      mediaDevices: { getUserMedia },
      geolocation: { getCurrentPosition: vi.fn() },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows what the browser allows', async () => {
    Object.assign(states, {
      microphone: 'granted',
      camera: 'denied',
      geolocation: 'prompt',
      'local-network': 'denied',
    })
    const { row, answer } = await open()
    expect(answer('notifications')).toBe('prompt')
    expect(answer('microphone')).toBe('granted')
    expect(row('microphone').find('button').exists()).toBe(false)
    expect(answer('camera')).toBe('denied')
    expect(row('camera').text()).toContain('settings of your browser')
    expect(row('location').find('button').exists()).toBe(true)
    // Only the browser itself can ask for this one
    expect(answer('localNetwork')).toBe('denied')
    expect(row('localNetwork').find('button').exists()).toBe(false)
  })

  it('leaves out the local network where browsers do not restrict it', async () => {
    const { row, answer } = await open()
    expect(row('localNetwork').exists()).toBe(false)
    expect(answer('microphone')).toBe('unknown')
    // Crashes some versions of Chrome
    expect(query).not.toHaveBeenCalledWith({ name: 'local-network-access' })
  })

  it('asks for the microphone and switches it off again', async () => {
    states.microphone = 'prompt'
    const stop = vi.fn()
    getUserMedia.mockImplementation(async () => {
      states.microphone = 'granted'
      return { getTracks: () => [{ stop }] }
    })
    const { row, answer } = await open()
    await row('microphone').find('button').trigger('click')
    await flushPromises()
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(stop).toHaveBeenCalled()
    expect(answer('microphone')).toBe('granted')
  })

  it('tells whether the browser keeps the diary, and what helps if it does not', async () => {
    let kept = false
    const persist = vi.fn(async () => kept)
    Object.assign(navigator, { storage: { persisted: async () => kept, persist } })
    const { row, answer } = await open()
    expect(answer('storage')).toBe('notYet')
    await row('storage').find('button').trigger('click')
    await flushPromises()
    expect(persist).toHaveBeenCalledOnce()
    expect(row('storage').find('[role="status"]').exists()).toBe(true)
    kept = true
    await row('storage').find('button').trigger('click')
    await flushPromises()
    expect(answer('storage')).toBe('granted')
    expect(row('storage').find('button').exists()).toBe(false)
  })

  it('says so if there is no camera', async () => {
    states.camera = 'prompt'
    getUserMedia.mockRejectedValue(new DOMException('', 'NotFoundError'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { row, answer } = await open()
    await row('camera').find('button').trigger('click')
    await flushPromises()
    expect(answer('camera')).toBe('prompt')
    expect(row('camera').find('[role="status"]').exists()).toBe(true)
  })

  it('sends the test notification through the service worker, as Android needs it', async () => {
    const showNotification = vi.fn()
    Object.assign(navigator, {
      serviceWorker: { getRegistration: async () => ({ showNotification }) },
    })
    const { row, answer } = await open()
    await row('notifications').find('button').trigger('click')
    await flushPromises()
    expect(answer('notifications')).toBe('granted')
    await row('notifications').find('button').trigger('click')
    await flushPromises()
    expect(showNotification).toHaveBeenCalledOnce()
  })
})
