/**
 * Shows the reminder to write and the one to make a backup, if they are turned
 * on (Settings → General and → Backup). Part of the service worker, see
 * `importScripts` in vite.config.ts. src/utils/reminder.ts keeps the notes this
 * reads, one per reminder.
 *
 * Each comes once, without a sound, and then not again until something is
 * written or backed up.
 */
const WEEK = 7 * 24 * 60 * 60 * 1000

/** From when on each may come, by its tag. Undefined if there is no reason for it. */
const REMINDERS = {
  'writing-reminder': (note) => note.lastWrittenAt + note.weeks * WEEK,
  'backup-reminder': (note) => note.dueAt,
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag in REMINDERS) event.waitUntil(remind(event.tag))
})

async function remind(tag) {
  if (!(await caches.has(tag))) return
  const cache = await caches.open(tag)
  const note = await (await cache.match(`/${tag}`))?.json()
  if (!note || note.remindedAt || !(Date.now() >= REMINDERS[tag](note))) return
  // The diary is open already
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (windows.some((client) => client.visibilityState === 'visible')) return

  await self.registration.showNotification(note.title, {
    body: note.body,
    tag,
    icon: '/web-app-manifest-192x192.png',
    silent: true,
  })
  await cache.put(`/${tag}`, Response.json({ ...note, remindedAt: Date.now() }))
}

self.addEventListener('notificationclick', (event) => {
  if (!(event.notification.tag in REMINDERS)) return
  event.notification.close()
  event.waitUntil(openDiary())
})

async function openDiary() {
  const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  // As it is, there may be unsaved text in it
  await (open ? open.focus() : self.clients.openWindow('/'))
}
