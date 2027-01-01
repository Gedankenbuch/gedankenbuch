import { ref } from 'vue'
import { useLockStore } from '@/stores/lock'

/** Set while the window that asks for the PIN is showing; takes its answer */
export const pinRequest = ref<((confirmed: boolean) => void) | null>(null)

/** What for: to show locked entries, or to change how the diary is protected */
type PinReason = 'locked' | 'security'
export const pinReason = ref<PinReason>('locked')

/** Answers the window that asks for the PIN, which closes it. */
export function answerPinRequest(confirmed: boolean): void {
  const answer = pinRequest.value
  pinRequest.value = null
  answer?.(confirmed)
}

function ask(reason: PinReason): Promise<boolean> {
  answerPinRequest(false) // one that is still open
  pinReason.value = reason
  return new Promise((resolve) => (pinRequest.value = resolve))
}

/**
 * Asks for the PIN or the passkey again before something locked is shown,
 * although the diary is open. Without a PIN there is nothing to ask for, and
 * while locked entries are showing it was asked already.
 */
export function useConfirmPin(): () => Promise<boolean> {
  const lockStore = useLockStore()
  return () => {
    if (!lockStore.hasPin || lockStore.entriesUnlocked) return Promise.resolve(true)
    return ask('locked')
  }
}

/**
 * Asks for the PIN or the passkey before the diary becomes less protected:
 * removing the PIN or changing encryption. Also while locked entries are
 * showing, as someone else may have picked up the device since.
 */
export function useConfirmSecurityChange(): () => Promise<boolean> {
  const lockStore = useLockStore()
  return () => (lockStore.hasPin ? ask('security') : Promise.resolve(true))
}

/** Reveals locked entries and collections, once it is clear who is asking. */
export function useShowLocked(): () => Promise<void> {
  const lockStore = useLockStore()
  const confirmPin = useConfirmPin()
  return async () => {
    if (await confirmPin()) lockStore.setEntriesUnlocked(true)
  }
}
