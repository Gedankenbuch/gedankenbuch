import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useBackupStore } from '@/stores/backup'
import { useConfigStore } from '@/stores/config'

export interface Trouble {
  /** i18n key */
  label: string
  to: RouteLocationRaw
}

/**
 * Something that used to work and has stopped, so the menu has to say it
 * aloud. What could merely be safer is left to the color of the shield, and a
 * server out of reach is normal away from home.
 */
export function useTrouble() {
  const config = useConfigStore()
  const backup = useBackupStore()

  return computed<Trouble | null>(() => {
    if (['error', 'auth failed'].includes(config.syncStatus)) {
      return { label: 'status.syncStopped', to: { name: 'settings', params: { page: 'sync' } } }
    }
    if (backup.state === 'failed') {
      return { label: 'status.backupFailed', to: { name: 'settings', params: { page: 'backup' } } }
    }
    return null
  })
}
