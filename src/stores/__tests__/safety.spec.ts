import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/services/db', () => ({
  default: {
    lastBackupId: 'settings/backup',
    getLastBackupAt: vi.fn(async () => null),
    saveLastBackupAt: vi.fn(async () => {}),
    compareWithRemote: vi.fn(),
    onSyncChange: vi.fn(),
  },
}))

import db from '@/services/db'
import { useConfigStore } from '../config'
import { useSafetyStore } from '../safety'

const compare = vi.mocked(db.compareWithRemote)
const outcome = (onlyLocal: string[] = []) => ({
  local: 5,
  remote: 5 - onlyLocal.length,
  onlyLocal,
  onlyRemote: [],
  differentRev: [],
})
const complete = () => useSafetyStore().checks.find((c) => c.id === 'complete')

describe('safety store', () => {
  let config: ReturnType<typeof useConfigStore>

  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    compare.mockReset().mockResolvedValue(outcome())
    config = useConfigStore()
    config.remoteUrl = 'https://a.b/c'
    config.remoteUsername = 'u'
    config.remotePassword = 'p'
    useSafetyStore().start()
  })
  afterEach(() => vi.useRealTimers())

  const settleSync = async () => {
    config.syncEnabled = true
    config.syncStatus = 'active'
    await nextTick()
    config.syncStatus = 'paused'
    await nextTick()
  }

  it('never contacts the server while sync is off', async () => {
    config.syncStatus = 'test ok'
    await nextTick()
    window.dispatchEvent(new Event('online'))
    await useSafetyStore().refresh()
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)
    expect(compare).not.toHaveBeenCalled()
  })

  it('compares once sync has settled, then at most every five minutes', async () => {
    await settleSync()
    expect(complete()?.level).toBe('pending')
    await vi.advanceTimersByTimeAsync(4000)
    expect(complete()).toMatchObject({ level: 'ok', params: { n: 5 } })
    await settleSync()
    await vi.advanceTimersByTimeAsync(60 * 1000)
    expect(compare).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(compare).toHaveBeenCalledTimes(2)
  })

  it('tries again when documents are missing', async () => {
    compare.mockResolvedValueOnce(outcome(['E-1']))
    await settleSync()
    await vi.advanceTimersByTimeAsync(4000)
    expect(complete()).toMatchObject({ level: 'warn', params: { n: 1 } })
    await vi.advanceTimersByTimeAsync(61 * 1000)
    expect(complete()?.level).toBe('ok')
  })

  it('does not repeat a refused login', async () => {
    compare.mockRejectedValue({ status: 401 })
    await settleSync()
    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000)
    expect(compare).toHaveBeenCalledTimes(1)
    expect(complete()?.result).toBe('failed')
  })

  it('forgets the outcome when sync is turned off', async () => {
    await settleSync()
    await vi.advanceTimersByTimeAsync(4000)
    config.syncEnabled = false
    config.syncStatus = 'disabled'
    await nextTick()
    await settleSync()
    expect(complete()?.level).toBe('pending')
  })
})
