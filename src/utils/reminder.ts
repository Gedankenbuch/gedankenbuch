/**
 * What the optional notifications have in common. There is no server that could
 * send them: the browser wakes public/reminders-sw.js now and then, which looks
 * at the note kept here. The diary itself stays closed, so this also works
 * while it is locked.
 */

export interface ReminderText {
  title: string
  body: string
}

export interface ReminderNote extends ReminderText {
  /** Set by the service worker. Nothing more comes until it is taken out. */
  remindedAt?: number
}

export type ReminderResult = 'on' | 'blocked' | 'not-installed'

/** Not part of TypeScript's DOM types, only some browsers have it */
interface PeriodicSyncManager {
  register(tag: string, options: { minInterval: number }): Promise<void>
  unregister(tag: string): Promise<void>
}
type Registration = ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager }

/** The browser wakes the service worker at most this often, usually less */
const CHECK_INTERVAL = 12 * 60 * 60 * 1000

export function isReminderSupported(): boolean {
  return (
    'caches' in globalThis &&
    'Notification' in globalThis &&
    'serviceWorker' in navigator &&
    'ServiceWorkerRegistration' in globalThis &&
    'periodicSync' in ServiceWorkerRegistration.prototype
  )
}

/** `tag` names the cache, the note in it, the sync and the notification, as in the service worker. */
export function createReminder<Note extends ReminderNote>(
  tag: 'writing-reminder' | 'backup-reminder',
) {
  async function read(): Promise<Note | null> {
    if (!('caches' in globalThis) || !(await caches.has(tag))) return null
    const stored = await (await caches.open(tag)).match(`/${tag}`)
    return stored ? ((await stored.json()) as Note) : null
  }

  async function write(note: Note): Promise<void> {
    await (await caches.open(tag)).put(`/${tag}`, Response.json(note))
  }

  /**
   * Call it from a click, as it asks for permission. Browsers only wake
   * installed apps, hence `not-installed`.
   */
  async function turnOn(note: Note): Promise<ReminderResult> {
    if ((await Notification.requestPermission()) !== 'granted') return 'blocked'
    const registration = (await navigator.serviceWorker.ready) as Registration
    try {
      await registration.periodicSync!.register(tag, { minInterval: CHECK_INTERVAL })
    } catch (error) {
      console.warn('The browser does not wake the app', error)
      return 'not-installed'
    }
    await write(note)
    return 'on'
  }

  async function turnOff(): Promise<void> {
    if (!('caches' in globalThis)) return
    await caches.delete(tag)
    const registration = (await navigator.serviceWorker?.getRegistration()) as
      Registration | undefined
    await registration?.periodicSync?.unregister(tag)
  }

  /** Does nothing while the reminder is off. */
  async function update(changes: Partial<Note>): Promise<void> {
    const note = await read()
    if (note) await write({ ...note, ...changes })
  }

  /** Changes the note so that the reminder can come again, and takes back one that is still shown. */
  async function restart(changes: Partial<Note>): Promise<void> {
    const note = await read()
    if (!note) return
    await write({ ...note, ...changes, remindedAt: undefined })
    if (!note.remindedAt) return
    const registration = await navigator.serviceWorker.ready
    for (const shown of await registration.getNotifications({ tag })) shown.close()
  }

  return { read, turnOn, turnOff, update, restart }
}
