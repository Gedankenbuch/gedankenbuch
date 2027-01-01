import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useEventListener } from '@vueuse/core'
import { useDialogStore } from '@/stores/dialog'
import { useLockStore } from '@/stores/lock'
import { matchShortcut } from '@/utils/shortcuts'
import { overlayStack } from '@/utils/overlayStack'
import { useAddEntry } from './useAddEntry'
import { diaryOpen } from './useFirstUseNotice'
import { useLockDiary } from './useLockDiary'
import { SIDE_PANEL, useSearchPanel } from './useSearchPanel'

/** Whether the list of shortcuts is showing */
export const shortcutsOpen = ref(false)

export function useAppShortcuts(actions: {
  toggleSidebar: () => void
  toggleFocusMode: () => void
}): void {
  const router = useRouter()
  const lockStore = useLockStore()
  const dialog = useDialogStore()
  const addEntry = useAddEntry()
  const lockDiary = useLockDiary()
  const { openSearch } = useSearchPanel()

  async function lock(): Promise<void> {
    if (!lockStore.hasPin) {
      shortcutsOpen.value = false
      await nextTick()
      // Offers to set a PIN, unless something else is in front
      if (!overlayStack.blocked([SIDE_PANEL])) lockDiary()
      return
    }
    // An open question can't be answered from the lock screen
    if (dialog.isOpen) dialog.cancel()
    shortcutsOpen.value = false
    lockDiary()
  }

  useEventListener(window, 'keydown', (e: KeyboardEvent) => {
    const action = matchShortcut(e)
    if (!action || e.defaultPrevented) return
    if (!diaryOpen.value) return
    if (lockStore.locked || router.currentRoute.value.meta.standalone) return
    e.preventDefault()
    if (e.repeat) return

    if (action === 'lock') return void lock()
    // A dialog, picture or picker is in front: finish that first
    if (overlayStack.blocked([SIDE_PANEL])) return

    if (action === 'search') void openSearch()
    else if (action === 'newEntry') void addEntry()
    else if (action === 'sidebar') actions.toggleSidebar()
    else if (action === 'focusMode') actions.toggleFocusMode()
    else shortcutsOpen.value = true
  })
}
