import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import db, { type SyncComparison } from '@/services/db'
import { appVersion, newVersion } from '@/release'
import { newestVersion, selfHosted } from '@/selfHost'
import { useConfigStore } from './config'
import { useBackupStore } from './backup'
import { useEntriesStore } from './entries'
import { useLockStore } from './lock'
import {
  evaluateSafety,
  overallSafety,
  type SyncCheckResult,
} from '@/utils/safetyChecks'

/** Let a burst of changes finish before comparing with the server */
const SETTLE_MS = 3000
/** While everything matches, compare at most this often */
const RECHECK_MS = 5 * 60 * 1000
/** After a mismatch or failure, try again after this, then ever less often */
const RETRY_MS = 60 * 1000
const MAX_RETRY_MS = 30 * 60 * 1000
/** Counting reads every entry, so it waits until the timeline has loaded */
const COUNT_DELAY_MS = 5000

/** Firefox asks the user whether a page may keep its data. The others decide without a question. */
export const browserAsksToKeep = () => /Firefox\//.test(navigator.userAgent)

/** Collects what the safety check (the shield in the menu) looks at. */
export const useSafetyStore = defineStore('safety', () => {
  const config = useConfigStore()
  const lock = useLockStore()
  const backup = useBackupStore()

  const now = ref(Date.now())
  const unencryptedCount = ref<number | null>(null)
  const comparison = ref<SyncCheckResult | null>(null)
  const comparing = ref(false)
  const lastBackupAt = ref<number | null | undefined>(undefined)
  const persisted = ref<boolean | null | undefined>(undefined)

  const checks = computed(() =>
    evaluateSafety({
      now: now.value,
      hasPin: lock.hasPin,
      lockTimeout: lock.lockTimeout,
      encryptionEnabled: lock.encryptionEnabled,
      encryptionUnlocked: !!lock.keyring,
      unencryptedCount: unencryptedCount.value,
      remoteUrl: config.remoteUrl,
      hasSyncLogin: !!config.remoteUsername && !!config.remotePassword,
      syncEnabled: config.syncEnabled,
      syncStatus: config.syncStatus,
      comparison: comparison.value,
      lastBackupAt: lastBackupAt.value,
      autoBackup: backup.state,
      persisted: persisted.value,
      appVersion,
      appUpdate: newVersion.value
        ? 'available'
        : selfHosted && !newestVersion.value
          ? 'unknown'
          : 'none',
    }),
  )
  const state = computed(() => overallSafety(checks.value))
  const todoCount = computed(
    () => checks.value.filter((c) => c.level === 'bad' || c.level === 'warn').length,
  )

  // The server is only asked while sync is on and has accepted the login
  const canCompare = () =>
    config.syncEnabled && ['connected', 'active', 'paused'].includes(config.syncStatus)

  let compareTimer: ReturnType<typeof setTimeout> | undefined
  let countTimer: ReturnType<typeof setTimeout> | undefined
  let retries = 0
  let running: Promise<SyncComparison> | null = null

  /** Compares every document with the server and keeps the outcome for the shield. */
  function compareWithServer(): Promise<SyncComparison> {
    running ??= compare().finally(() => {
      running = null
    })
    return running
  }

  async function compare(): Promise<SyncComparison> {
    clearTimeout(compareTimer)
    comparing.value = true
    let retry = true
    try {
      const result = await db.compareWithRemote()
      const missing =
        result.onlyLocal.length + result.onlyRemote.length + result.differentRev.length
      if (config.syncEnabled) {
        comparison.value = missing
          ? { at: Date.now(), ok: false, reason: 'pending', missing }
          : { at: Date.now(), ok: true, total: result.local }
      }
      retry = missing > 0
      return result
    } catch (e) {
      if (canCompare()) comparison.value = { at: Date.now(), ok: false, reason: 'failed' }
      // Repeated failed logins would lock the account on the server
      if ([401, 403].includes((e as { status?: number })?.status ?? 0)) retry = false
      throw e
    } finally {
      comparing.value = false
      if (retry) scheduleCompare(Math.min(RETRY_MS * 2 ** retries++, MAX_RETRY_MS))
      else retries = 0
    }
  }

  function scheduleCompare(delay: number) {
    clearTimeout(compareTimer)
    if (!canCompare()) return
    compareTimer = setTimeout(() => {
      if (canCompare()) compareWithServer().catch((e) => console.warn('Sync check failed', e))
    }, delay)
  }

  /** Sync went quiet: see whether everything really arrived. */
  function compareSoon() {
    const last = comparison.value
    const wait = last?.ok ? last.at + RECHECK_MS - Date.now() : 0
    scheduleCompare(Math.max(SETTLE_MS, wait))
  }

  async function refreshUnencrypted() {
    if (!lock.encryptionEnabled || !lock.keyring) {
      unencryptedCount.value = null
      return
    }
    unencryptedCount.value = await useEntriesStore().countUnencryptedEntries()
  }

  async function refreshBackup() {
    lastBackupAt.value = await db.getLastBackupAt()
  }

  async function refreshPersisted() {
    persisted.value = navigator.storage?.persisted ? await navigator.storage.persisted() : null
  }

  /** Asks the browser to never clear the diary. Returns whether it agreed. */
  async function requestPersistence(): Promise<boolean> {
    const granted = (await navigator.storage?.persist?.()) ?? false
    await refreshPersisted()
    return granted
  }

  async function keepAsking(): Promise<void> {
    await refreshPersisted()
    if (persisted.value === false) await requestPersistence()
  }

  /** Looks at everything again, for the safety page. */
  async function refresh() {
    now.value = Date.now()
    const jobs = [refreshBackup(), refreshPersisted(), refreshUnencrypted()]
    if (canCompare()) jobs.push(compareWithServer().then(() => {}))
    for (const result of await Promise.allSettled(jobs)) {
      if (result.status === 'rejected') console.warn('Safety check failed', result.reason)
    }
  }

  let started = false
  /** Keeps the shield up to date. Call once the config and lock stores are loaded. */
  function start() {
    if (started) return
    started = true

    const logged = (what: string) => (e: unknown) => console.warn(`Safety check: ${what}`, e)
    refreshBackup().catch(logged('backup date'))
    // The others agree once the diary is used regularly
    ;(browserAsksToKeep() ? refreshPersisted() : keepAsking()).catch(logged('storage'))

    watch(
      () => config.syncStatus,
      (status) => {
        if (status === 'paused') compareSoon()
        if (!config.syncEnabled) {
          clearTimeout(compareTimer)
          comparison.value = null
          retries = 0
        }
      },
      { immediate: true },
    )
    watch(
      () => lock.keyring,
      (keyring) => {
        clearTimeout(countTimer)
        unencryptedCount.value = null
        if (keyring) {
          countTimer = setTimeout(
            () => refreshUnencrypted().catch(logged('unencrypted entries')),
            COUNT_DELAY_MS,
          )
        }
      },
      { immediate: true },
    )
    watch(
      () => backup.notedAt,
      () => refreshBackup().catch(logged('backup date')),
    )
    db.onSyncChange((change) => {
      if (change.change?.docs?.some((d) => d._id === db.lastBackupId)) {
        refreshBackup().catch(logged('backup date'))
      }
    })
    window.addEventListener('online', compareSoon)
  }

  return {
    checks,
    state,
    todoCount,
    comparing,
    unencryptedCount,
    compareWithServer,
    requestPersistence,
    refresh,
    start,
  }
})
