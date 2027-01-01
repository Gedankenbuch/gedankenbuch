import { ref } from 'vue'
import db from '@/services/db'
import { useBackupStore } from '@/stores/backup'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'
import { activeRecording } from '@/utils/activeRecording'
import { migration } from '@/utils/migration'

/** Whether the window for choosing a first PIN is showing */
export const pinSetupOpen = ref(false)

/** Whether the diary is waiting for an upload, a backup or encrypting to finish before it locks */
export const waitingToLock = ref(false)

/** Locking must not depend on a database that doesn't answer */
const COUNT_TIMEOUT_MS = 1000

/** How many changes the sync server doesn't have yet; 0 if that can't be told. */
export async function countUnsynced(): Promise<number> {
  const config = useConfigStore()
  if (!config.syncEnabled) return 0
  try {
    return await Promise.race([
      db.countUnsynced(config.remoteUrl).then((n) => n ?? 0),
      new Promise<number>((resolve) => setTimeout(() => resolve(0), COUNT_TIMEOUT_MS)),
    ])
  } catch (e) {
    console.warn('Failed to count unsynced changes', e)
    return 0
  }
}

/** Whether changes are being uploaded now, so that waiting makes sense. */
export function isSyncReachable(): boolean {
  const { syncEnabled, syncStatus } = useConfigStore()
  return syncEnabled && ['connected', 'active', 'paused'].includes(syncStatus)
}

/**
 * Locks the diary. Without a PIN there is nothing to lock with, so it offers to
 * set one. Sync, backups and encrypting end with the lock, so while one is busy it
 * asks first; locking again then locks at once.
 */
export function useLockDiary(): () => void {
  const lockStore = useLockStore()

  async function lockAfterSync(): Promise<void> {
    // Saving it is a change to upload as well
    if (activeRecording.exists()) await activeRecording.finish()
    const unsynced = await countUnsynced()
    if (lockStore.locked) return
    if (unsynced && isSyncReachable()) waitingToLock.value = true
    else lockStore.lock()
  }

  return () => {
    if (!lockStore.hasPin) pinSetupOpen.value = true
    else if (waitingToLock.value) lockStore.lock()
    else if (useBackupStore().running || migration.value) waitingToLock.value = true
    else if (!isSyncReachable()) lockStore.lock()
    else void lockAfterSync()
  }
}
