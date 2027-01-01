import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import WaitingToLock from '../WaitingToLock.vue'
import { useLockDiary, waitingToLock } from '@/composables/useLockDiary'
import { activeRecording } from '@/utils/activeRecording'
import { migration } from '@/utils/migration'

const h = vi.hoisted(() => ({
  count: vi.fn<() => Promise<number | null>>(),
  lock: { locked: false, hasPin: true, lock: vi.fn() },
  backup: { running: false, progress: null as { done: number; total: number } | null },
  config: { syncEnabled: true, syncStatus: 'active', remoteUrl: 'https://couch.invalid/diary' },
}))
vi.mock('@/services/db', () => ({ default: { countUnsynced: h.count } }))
vi.mock('@/stores/lock', () => ({ useLockStore: () => h.lock }))
vi.mock('@/stores/backup', () => ({ useBackupStore: () => h.backup }))
vi.mock('@/stores/config', () => ({ useConfigStore: () => h.config }))

beforeEach(() => {
  vi.useFakeTimers()
  h.lock.lock.mockReset()
  h.lock.locked = false
  h.count.mockReset().mockResolvedValue(2)
  Object.assign(h.config, { syncEnabled: true, syncStatus: 'active' })
  Object.assign(h.backup, { running: false, progress: null })
  waitingToLock.value = false
  migration.value = null
})
afterEach(() => vi.useRealTimers())

describe('locking while changes are being uploaded', () => {
  it('asks first, and locks at once when told again', async () => {
    const lockDiary = useLockDiary()
    lockDiary()
    await flushPromises()
    expect(waitingToLock.value).toBe(true)
    expect(h.lock.lock).not.toHaveBeenCalled()
    lockDiary()
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('locks without a question when everything is uploaded', async () => {
    h.count.mockResolvedValue(0)
    useLockDiary()()
    await flushPromises()
    expect(waitingToLock.value).toBe(false)
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it.each([
    ['sync is off', { syncEnabled: false, syncStatus: 'disabled' }],
    ['the server is out of reach', { syncStatus: 'offline' }],
  ])('locks at once when %s', (_, config) => {
    Object.assign(h.config, config)
    useLockDiary()()
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('asks while a backup is running, also without sync', () => {
    Object.assign(h.config, { syncEnabled: false, syncStatus: 'disabled' })
    h.backup.running = true
    useLockDiary()()
    expect(waitingToLock.value).toBe(true)
    expect(h.lock.lock).not.toHaveBeenCalled()
  })

  it('asks while the entries are being encrypted, then locks by itself', async () => {
    Object.assign(h.config, { syncEnabled: false, syncStatus: 'disabled' })
    migration.value = { kind: 'encrypting', done: 1, total: 4 }
    useLockDiary()()
    expect(waitingToLock.value).toBe(true)
    const wrapper = mount(WaitingToLock, { global: { mocks: { $t: (key: string) => key } } })
    await flushPromises()
    expect(wrapper.text()).toContain('e2e.encrypting')
    expect(wrapper.text()).toContain('25 %')
    expect(h.lock.lock).not.toHaveBeenCalled()
    migration.value = null
    await vi.advanceTimersByTimeAsync(500)
    expect(h.lock.lock).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('locks even if the database does not answer', async () => {
    h.count.mockReturnValue(new Promise(() => {}))
    useLockDiary()()
    await vi.advanceTimersByTimeAsync(1000)
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('saves a recording before it looks', async () => {
    const recording = {
      isRunning: () => true,
      finish: vi.fn(async () => expect(h.count).not.toHaveBeenCalled()),
    }
    activeRecording.start(recording)
    useLockDiary()()
    await flushPromises()
    activeRecording.end(recording)
    expect(recording.finish).toHaveBeenCalledOnce()
    expect(waitingToLock.value).toBe(true)
  })
})

describe('WaitingToLock', () => {
  let wrapper: ReturnType<typeof mount>
  beforeEach(async () => {
    waitingToLock.value = true
    wrapper = mount(WaitingToLock, {
      global: { mocks: { $t: (key: string, named?: { n: number }) => `${key} ${named?.n ?? ''}` } },
    })
    await flushPromises()
  })
  afterEach(() => wrapper.unmount())

  it('locks by itself once everything is uploaded', async () => {
    expect(wrapper.text()).toContain('waitingToLock.title 2')
    h.count.mockResolvedValue(1)
    await vi.advanceTimersByTimeAsync(500)
    expect(wrapper.text()).toContain('waitingToLock.title 1')
    expect(h.lock.lock).not.toHaveBeenCalled()
    h.count.mockResolvedValue(0)
    await vi.advanceTimersByTimeAsync(500)
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('locks after five minutes without progress', async () => {
    await vi.advanceTimersByTimeAsync(4.5 * 60_000)
    expect(h.lock.lock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('can be told to lock now or to stay open', async () => {
    await wrapper.find('[data-test="lock-anyway"]').trigger('click')
    expect(h.lock.lock).toHaveBeenCalledOnce()
    await wrapper.find('[data-test="stay-open"]').trigger('click')
    expect(waitingToLock.value).toBe(false)
  })

  it('waits for the backup as well, and as long as it gets on', async () => {
    h.count.mockResolvedValue(0)
    Object.assign(h.backup, { running: true, progress: { done: 1, total: 4 } })
    await vi.advanceTimersByTimeAsync(4 * 60_000)
    expect(wrapper.text()).toContain('waitingToLock.backupInfo')
    h.backup.progress = { done: 2, total: 4 }
    await vi.advanceTimersByTimeAsync(4 * 60_000)
    expect(h.lock.lock).not.toHaveBeenCalled()
    Object.assign(h.backup, { running: false, progress: null })
    await vi.advanceTimersByTimeAsync(500)
    expect(h.lock.lock).toHaveBeenCalledOnce()
  })

  it('says so when the server gets out of reach', async () => {
    h.config.syncStatus = 'offline'
    await vi.advanceTimersByTimeAsync(500)
    expect(wrapper.text()).toContain('waitingToLock.offline')
  })
})
