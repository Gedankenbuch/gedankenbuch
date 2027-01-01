import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isBackupReminderOn, noteBackupDue, turnOnBackupReminder } from '../backupReminder'
import { isReminderSupported } from '../reminder'
import {
  getReminderWeeks,
  noteWriting,
  turnOffReminder,
  turnOnReminder,
  updateReminder,
} from '../writingReminder'

const DAY = 24 * 60 * 60 * 1000
const text = { title: 'How have you been?', body: 'It has been a while.' }

type Handler = (event: Record<string, unknown>) => void
let stored: Map<string, Map<string, string>>
let handlers: Record<string, Handler>
let windows: { visibilityState: string; focus: () => void }[]
const shown = { close: vi.fn() }
const showNotification = vi.fn()
const openWindow = vi.fn()
const register = vi.fn()
const unregister = vi.fn()
const requestPermission = vi.fn()

/** Runs the service worker's own file against the same storage as the app. */
function loadServiceWorker() {
  handlers = {}
  const self = {
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    clients: { matchAll: async () => windows, openWindow },
    registration: { showNotification },
  }
  new Function('self', readFileSync('public/reminders-sw.js', 'utf8'))(self)
}

async function fire(type: string, event: Record<string, unknown>) {
  let done: unknown
  handlers[type]({ ...event, waitUntil: (p: unknown) => (done = p) })
  await done
}
const wake = (tag = 'writing-reminder') => fire('periodicsync', { tag })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 12) })
  vi.clearAllMocks()
  stored = new Map()
  windows = []
  vi.stubGlobal('caches', {
    has: async (name: string) => stored.has(name),
    delete: async (name: string) => stored.delete(name),
    open: async (name: string) => {
      if (!stored.has(name)) stored.set(name, new Map())
      const cache = stored.get(name)!
      return {
        match: async (key: string) => (cache.has(key) ? new Response(cache.get(key)) : undefined),
        put: async (key: string, value: Response) => void cache.set(key, await value.text()),
      }
    },
  })
  const registration = {
    periodicSync: { register, unregister },
    getNotifications: async () => [shown],
  }
  vi.stubGlobal('Notification', { requestPermission })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: Promise.resolve(registration), getRegistration: async () => registration },
  })
  requestPermission.mockResolvedValue('granted')
  register.mockResolvedValue(undefined)
  loadServiceWorker()
})

const later = (days: number) => vi.setSystemTime(Date.now() + days * DAY)

describe('the reminder to write', () => {
  it('comes once after the chosen time, silently', async () => {
    expect(await turnOnReminder(2, text)).toBe('on')
    later(13)
    await wake()
    expect(showNotification).not.toHaveBeenCalled()

    later(1)
    await wake()
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification).toHaveBeenCalledWith(
      text.title,
      expect.objectContaining({ body: text.body, silent: true }),
    )

    later(100)
    await wake()
    expect(showNotification).toHaveBeenCalledTimes(1)
  })

  it('waits anew after something was written, and takes the shown one back', async () => {
    await turnOnReminder(1, text)
    later(8)
    await wake()
    await noteWriting(Date.now())
    expect(shown.close).toHaveBeenCalled()

    later(6)
    await wake()
    expect(showNotification).toHaveBeenCalledTimes(1)
    later(1)
    await wake()
    expect(showNotification).toHaveBeenCalledTimes(2)
  })

  it('is not moved by older entries or by dates in the future', async () => {
    await turnOnReminder(1, text)
    await noteWriting(Date.now() + 30 * DAY)
    later(7)
    await noteWriting(Date.now() - 10 * DAY)
    await wake()
    expect(showNotification).toHaveBeenCalledTimes(1)
  })

  it('stays away while the diary is in view', async () => {
    await turnOnReminder(1, text)
    later(8)
    windows = [{ visibilityState: 'visible', focus: vi.fn() }]
    await wake()
    expect(showNotification).not.toHaveBeenCalled()
    windows = []
    await wake()
    expect(showNotification).toHaveBeenCalledTimes(1)
  })

  it('uses a changed time and language', async () => {
    await turnOnReminder(1, text)
    await updateReminder({ weeks: 4, title: 'Wie geht es dir?' })
    expect(await getReminderWeeks()).toBe(4)
    later(27)
    await wake()
    expect(showNotification).not.toHaveBeenCalled()
    later(1)
    await wake()
    expect(showNotification).toHaveBeenCalledWith('Wie geht es dir?', expect.anything())
  })

  it('stops when turned off, and keeps nothing', async () => {
    await turnOnReminder(1, text)
    await turnOffReminder()
    expect(unregister).toHaveBeenCalled()
    await noteWriting(Date.now())
    await updateReminder({ weeks: 2 })
    expect(stored.size).toBe(0)
    later(30)
    await wake()
    expect(showNotification).not.toHaveBeenCalled()
  })

  it('stays off without permission or if the app is not installed', async () => {
    requestPermission.mockResolvedValue('denied')
    expect(await turnOnReminder(1, text)).toBe('blocked')
    requestPermission.mockResolvedValue('granted')
    register.mockRejectedValue(new DOMException('', 'NotAllowedError'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await turnOnReminder(1, text)).toBe('not-installed')
    expect(await getReminderWeeks()).toBeNull()
  })

  it('also comes once for a backup, as soon as one is due', async () => {
    const note = { title: 'Backup', body: 'Time for one' }
    await noteBackupDue(Date.now())
    expect(await isBackupReminderOn()).toBe(false)
    expect(await turnOnBackupReminder(note)).toBe('on')
    later(30)
    await wake('backup-reminder')
    expect(showNotification).not.toHaveBeenCalled()

    const dueAt = Date.now() + DAY
    await noteBackupDue(dueAt)
    await wake('backup-reminder')
    expect(showNotification).not.toHaveBeenCalled()
    later(1)
    await wake('backup-reminder')
    await noteBackupDue(dueAt)
    await wake('backup-reminder')
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification).toHaveBeenCalledWith(
      'Backup',
      expect.objectContaining({ tag: 'backup-reminder' }),
    )

    await noteBackupDue(undefined)
    expect(shown.close).toHaveBeenCalled()
    later(30)
    await wake('backup-reminder')
    expect(showNotification).toHaveBeenCalledTimes(1)
  })

  it('opens the diary, or shows the one that is open', async () => {
    const notification = { tag: 'writing-reminder', close: vi.fn() }
    await fire('notificationclick', { notification })
    expect(openWindow).toHaveBeenCalledWith('/')
    const focus = vi.fn()
    windows = [{ visibilityState: 'hidden', focus }]
    await fire('notificationclick', { notification })
    expect(focus).toHaveBeenCalled()
    expect(openWindow).toHaveBeenCalledTimes(1)
  })

  it('is not offered where the browser never wakes the app', () => {
    expect(isReminderSupported()).toBe(false)
  })
})
