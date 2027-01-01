import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

import { useLockStore } from '../lock'
import { activeRecording, type ActiveRecording } from '@/utils/activeRecording'

let recording: ActiveRecording

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  activeRecording.end(recording)
  vi.useRealTimers()
})

it('saves a recording before it locks', async () => {
  const lock = useLockStore()
  lock.hasPin = true
  let saved!: () => void
  recording = { isRunning: () => true, finish: () => new Promise((r) => (saved = r)) }
  activeRecording.start(recording)

  lock.lock()
  await flushPromises()
  expect(lock.locked).toBe(false)
  saved()
  await flushPromises()
  expect(lock.locked).toBe(true)
})

it('locks even if the recording never finishes', async () => {
  vi.useFakeTimers()
  const lock = useLockStore()
  lock.hasPin = true
  recording = { isRunning: () => true, finish: () => new Promise(() => {}) }
  activeRecording.start(recording)

  lock.lock()
  await vi.advanceTimersByTimeAsync(5000)
  expect(lock.locked).toBe(true)
})
