import { useLockStore } from '@/stores/lock'
import { editSession } from '@/utils/editSession'

/**
 * Covers locked entries and collections again after they were revealed. One
 * that is being edited disappears with it, so unsaved text is asked about first.
 */
export function useHideLocked(): () => Promise<void> {
  const lockStore = useLockStore()
  return async () => {
    if (await editSession.leave()) lockStore.setEntriesUnlocked(false)
  }
}
