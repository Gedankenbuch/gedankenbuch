import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { mount } from '@vue/test-utils'
import BackupRunning from '../BackupRunning.vue'

const store = reactive({ running: false, progress: null as { done: number; total: number } | null })
vi.mock('@/stores/backup', () => ({ useBackupStore: () => store }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const closing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

it('asks to keep the diary open while a longer backup runs', async () => {
  const wrapper = mount(BackupRunning)
  const notice = () => wrapper.find('[data-test=backup-running]')
  expect(closing()).toBe(false)

  store.running = true
  store.progress = { done: 1, total: 4 }
  await vi.advanceTimersByTimeAsync(1000)
  expect(notice().exists()).toBe(false)
  await vi.advanceTimersByTimeAsync(1500)
  expect(notice().text()).toContain('25 %')
  expect(closing()).toBe(true)

  store.running = false
  await vi.advanceTimersByTimeAsync(0)
  expect(notice().exists()).toBe(false)
})
