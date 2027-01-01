import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref, type Ref } from 'vue'
import LockScreen from '../LockScreen.vue'

const mocks = vi.hoisted(() => ({
  focused: null as unknown as Ref<boolean>,
  lock: {
    locked: true,
    biometricCredentialId: 'id' as string | null,
    unlock: vi.fn(),
    unlockWithBiometrics: vi.fn(),
  },
}))
vi.mock('@/stores/lock', () => ({ useLockStore: () => mocks.lock }))
vi.mock('@/stores/drafts', () => ({ useDraftsStore: () => ({ takeLandingRoute: () => '/' }) }))
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({ lockStyle: 'discs', lockSeason: 'winter' }),
}))
vi.mock('@/composables/useSharedContent', () => ({ useSharedContent: () => vi.fn() }))
vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@vueuse/core', () => ({ useWindowFocus: () => mocks.focused }))

/** Like the real request: open until it is aborted */
const unanswered = (signal: AbortSignal) =>
  new Promise<boolean>((resolve) => signal.addEventListener('abort', () => resolve(false)))

const open = () =>
  mount(LockScreen, {
    global: { stubs: { LockBackground: true, LockSkyInfo: true, HelpLinks: true, RouterLink: true } },
  })

async function refocus() {
  mocks.focused.value = false
  await nextTick()
  mocks.focused.value = true
  await nextTick()
}

describe('asking for the fingerprint on the lock screen', () => {
  const ask = mocks.lock.unlockWithBiometrics
  let wrapper: ReturnType<typeof open>

  beforeEach(() => {
    vi.useFakeTimers()
    ask.mockReset().mockImplementation(unanswered)
    mocks.focused = ref(false)
    wrapper = open()
  })
  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('gives up quietly and does not ask again on the next focus', async () => {
    await refocus()
    expect(ask).toHaveBeenCalledTimes(1)
    const signal: AbortSignal = ask.mock.calls[0]![0]
    expect(signal.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(signal.aborted).toBe(true)

    await vi.advanceTimersByTimeAsync(1000)
    await refocus()
    expect(ask).toHaveBeenCalledTimes(1)

    await wrapper.get('button').trigger('click')
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('does not ask on focus after a tapped request was cancelled', async () => {
    ask.mockResolvedValue(false)
    await wrapper.get('button').trigger('click')
    await flushPromises()
    await refocus() // the dialog had taken the focus and gives it back
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('closes the request when the PIN is used instead or the screen goes away', async () => {
    await refocus()
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(ask.mock.calls[0]![0].aborted).toBe(true)
    await flushPromises()

    await wrapper.findAll('button')[1]!.trigger('click') // back to biometrics
    await wrapper.get('button').trigger('click')
    expect(ask).toHaveBeenCalledTimes(2)
    wrapper.unmount()
    expect(ask.mock.calls[1]![0].aborted).toBe(true)
  })
})
