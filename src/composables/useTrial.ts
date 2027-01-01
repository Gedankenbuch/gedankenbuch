import { onScopeDispose, watch } from 'vue'
import db from '@/services/db'
import { useConfigStore } from '@/stores/config'
import { editSession } from '@/utils/editSession'
import {
  finishSetup,
  noticeConfirmed,
  samples,
  setupDone,
  TRIAL_ENTRIES,
  trialEnded,
  trialStarted,
} from './useFirstUseNotice'

/**
 * Brings the setup back once there are enough own entries. Only at the start and
 * after an entry was edited, so that nobody is interrupted while writing.
 */
export function useTrial(): { checkTrial: () => Promise<void> } {
  const config = useConfigStore()

  async function checkTrial(): Promise<void> {
    if (setupDone.value || !trialStarted.value || trialEnded.value) return
    try {
      const count = await db.countEntries(Object.keys(samples()), TRIAL_ENTRIES)
      // Another entry can have been opened for writing meanwhile, or sync turned on
      if (count >= TRIAL_ENTRIES && !setupDone.value && !editSession.isActive()) {
        trialEnded.value = true
      }
    } catch (e) {
      console.warn('Failed to count the entries of the trial', e)
    }
  }

  // Sync needs a PIN and encryption and is a second copy, so nothing is left to set up
  watch(
    () => config.syncEnabled && noticeConfirmed.value,
    (on) => on && finishSetup(),
    { immediate: true },
  )
  onScopeDispose(editSession.onEnd(() => void checkTrial()))
  return { checkTrial }
}
