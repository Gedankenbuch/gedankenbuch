import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import db, { type BackupConfig, type BackupInterval } from '@/services/db'
import type { BackupSink } from '@/services/backup'
import {
  canPickFolder,
  folderBackupName,
  loadFolder,
  removeFile,
  saveFolder,
  writeFile,
  type BackupFolder,
} from '@/services/backupFolder'
import type { AutoBackupState } from '@/utils/safetyChecks'
import { noteBackupDue } from '@/utils/backupReminder'
import { localDateKey } from '@/utils/localDate'
import { useEntriesStore } from './entries'
import { useLockStore } from './lock'

/** How often to look for changes. A minute without a new one means that writing has paused. */
const LOOK_MS = 60 * 1000
/** After the start or an unlock, once the timeline has loaded */
const FIRST_LOOK_MS = 5 * 1000
const RETRY_MS = 60 * 60 * 1000

const INTERVAL_DAYS: Record<Exclude<BackupInterval, 'manual'>, number> = {
  day: 1,
  week: 7,
  month: 30,
}

const isToday = (at: number) => localDateKey(new Date(at)) === localDateKey(new Date())

/** The day `days` calendar days later, whatever the time of day. */
function dueDate(lastAt: number | null, days: number): number {
  if (!lastAt) return 0
  const due = new Date(lastAt)
  due.setHours(0, 0, 0, 0)
  due.setDate(due.getDate() + days)
  return due.getTime()
}

const readwrite = { mode: 'readwrite' } as const

/**
 * Makes backups: into a folder, also by itself, or as a download. They are
 * encrypted with the diary's key, so the diary has to be encrypted first.
 */
export const useBackupStore = defineStore('backup', () => {
  const lock = useLockStore()

  const canUseFolder = canPickFolder()
  /** Null until a folder is chosen or a backup downloaded */
  const config = shallowRef<BackupConfig | null>(null)
  const progress = ref<{ done: number; total: number } | null>(null)
  const running = ref(false)
  /** A backup is due, and the browser wants a click before the folder can be used */
  const needsPermission = ref(false)
  const failure = ref<'folder' | 'other' | null>(null)

  /** After a failure, not again before this */
  let retryAt = 0

  /** Whether backups are downloaded, which needs the user each time */
  const byHand = computed(() => !!config.value && !(canUseFolder && config.value.folder))
  /** After how many days the app offers to download the next one; null if it doesn't. */
  const offerInterval = computed(() => {
    const c = config.value
    return byHand.value && c && c.every !== 'manual' ? INTERVAL_DAYS[c.every] : null
  })
  /** A download is due */
  const downloadDue = ref(false)

  /** How often backups are made without the user; null if they aren't. */
  const interval = computed(() => {
    const c = config.value
    return canUseFolder && c?.folder && c.every !== 'manual' ? INTERVAL_DAYS[c.every] : null
  })

  const state = computed<AutoBackupState>(() => {
    if (!interval.value) return 'off'
    if (failure.value || (lock.initialized && !lock.encryptionEnabled)) return 'failed'
    return needsPermission.value ? 'waiting' : 'ok'
  })

  /** Whether entries can be read now, and there is a key for the backup. */
  const canRead = () =>
    lock.initialized && !lock.locked && !lock.encryptionOffElsewhere && !!lock.keyring

  async function save(changes: Partial<BackupConfig>) {
    const next: BackupConfig = {
      device: crypto.randomUUID().slice(0, 4),
      folder: null,
      every: 'week',
      seq: 0,
      lastAt: null,
      ...config.value,
      ...changes,
    }
    await db.saveBackupConfig(next)
    config.value = next
  }

  /** Uses this folder from now on, and makes the first backup there. */
  async function setFolder(folder: BackupFolder) {
    await saveFolder(folder)
    downloadDue.value = false
    await save({ folder: folder.name, unfinished: undefined, lastAt: null, seq: 0 })
    await backUp()
  }

  async function setInterval(every: BackupInterval) {
    needsPermission.value = false
    downloadDue.value = false
    changed = false
    await save({ every })
    remindOf(undefined)
  }

  async function noteBackup(at: number) {
    // The date is synced, so once a day is enough
    const known = await db.getLastBackupAt()
    if (!known || !isToday(known)) await db.saveLastBackupAt(at)
    notedAt.value = at
  }
  /** When this device last finished a backup since the app started */
  const notedAt = ref<number | null>(null)

  const exportTo = (sink: BackupSink) =>
    useEntriesStore().exportBackup(sink, (done, total) => {
      progress.value = { done, total }
    })

  /**
   * Writes a backup into a file outside the folder. Call `noteDownload` once
   * the file is there.
   */
  async function download(sink: BackupSink): Promise<{ entries: number; seq: number | string }> {
    if (running.value || !canRead()) throw new Error('No backup possible now')
    running.value = true
    try {
      const seq = await db.latestSeq() // before reading, so later changes count as new
      return { entries: await exportTo(sink), seq }
    } finally {
      running.value = false
      progress.value = null
    }
  }

  async function noteDownload(seq: number | string) {
    const lastAt = Date.now()
    // With a folder, the backups there go on as before
    if (!config.value || byHand.value) {
      await save({ seq, lastAt, every: config.value?.every ?? 'month' })
      downloadDue.value = false
      changed = false
      remindOf(undefined)
    }
    await noteBackup(lastAt)
  }

  /** For the notification. The backups don't depend on it. */
  function remindOf(dueAt: number | undefined) {
    noteBackupDue(dueAt).catch((e) => console.warn('Failed to update the backup reminder', e))
  }

  /**
   * Makes a backup in the folder now. From a click, `ask` lets the browser ask
   * for the folder again, which Chrome on Android wants after each start.
   */
  async function backUp(ask = false): Promise<boolean> {
    if (!config.value || running.value || !canRead()) return false
    running.value = true
    try {
      const folder = await loadFolder()
      if (!folder) throw new DOMException('The folder is unknown', 'NotFoundError')
      let permission = await folder.queryPermission(readwrite)
      // Before anything slow, or the browser forgets the click
      if (permission !== 'granted' && ask) permission = await folder.requestPermission(readwrite)
      needsPermission.value = permission !== 'granted'
      if (permission !== 'granted') {
        remindOf(dueDate(Date.now(), 1))
        return false
      }
      // Only one of several open tabs
      if (!navigator.locks) return await write(folder)
      return await navigator.locks.request('gedankenbuch-auto-backup', { ifAvailable: true }, (l) =>
        l ? write(folder) : false,
      )
    } catch (e) {
      if (!canRead()) return false // locked meanwhile; it goes on after the unlock
      console.error('Backup failed', e)
      failure.value = (e as Error).name === 'NotFoundError' ? 'folder' : 'other'
      retryAt = Date.now() + RETRY_MS
      return false
    } finally {
      running.value = false
      progress.value = null
    }
  }

  async function write(folder: BackupFolder): Promise<boolean> {
    config.value = await db.getBackupConfig() // another tab may have changed it
    if (!config.value) return false
    const { device, unfinished } = config.value
    if (unfinished) await removeFile(folder, unfinished)

    const name = folderBackupName(device)
    const seq = await db.latestSeq() // before reading, so later changes count as new
    await save({ unfinished: name })
    await writeFile(folder, name, exportTo)
    const lastAt = Date.now()
    await save({ seq, lastAt, unfinished: undefined })
    failure.value = null
    remindOf(undefined)
    await noteBackup(lastAt)
    return true
  }

  let seen: number | string | undefined
  let unchanged: number | string | undefined
  /** Something is new since the last download */
  let changed = false

  /** An empty diary needs no backup either */
  const isWorthIt = async (saved: number | string) =>
    (await db.hasContentChangedSince(saved)) && (await db.listEntryIds()).length > 0

  async function lookForDownload(days: number) {
    if (downloadDue.value) return
    const { lastAt, seq: saved } = config.value!
    if (!changed) {
      const seq = await db.latestSeq()
      if (seq === unchanged) return
      if (!(await isWorthIt(saved))) {
        unchanged = seq
        return
      }
      changed = true
    }
    const dueAt = dueDate(lastAt, days)
    remindOf(dueAt)
    downloadDue.value = Date.now() >= dueAt
  }

  async function look() {
    if (running.value || !canRead()) return
    if (offerInterval.value) return lookForDownload(offerInterval.value)
    if (!interval.value) return
    const { lastAt, seq: saved } = config.value!
    if (Date.now() < retryAt || Date.now() < dueDate(lastAt, interval.value)) return
    const seq = await db.latestSeq()
    const settled = seen === undefined || seq === seen
    seen = seq
    if (!settled || seq === unchanged) return
    if (!(await isWorthIt(saved))) {
      unchanged = seq
      return
    }
    await backUp()
  }

  let started = false
  /** Call once the lock store is loaded. */
  async function start() {
    if (started) return
    started = true
    config.value = await db.getBackupConfig()
    let timer: ReturnType<typeof setTimeout> | undefined
    const next = (delay: number) => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        await look().catch((e) => console.warn('Looking for changes to back up failed', e))
        next(LOOK_MS)
      }, delay)
    }
    // Soon after an unlock, as a phone may only be used briefly
    watch(canRead, (can) => can && next(FIRST_LOOK_MS), { immediate: true })
  }

  return {
    canUseFolder,
    config,
    interval,
    byHand,
    offerInterval,
    downloadDue,
    state,
    running,
    progress,
    failure,
    needsPermission,
    notedAt,
    setFolder,
    setInterval,
    download,
    noteDownload,
    backUp,
    start,
  }
})
