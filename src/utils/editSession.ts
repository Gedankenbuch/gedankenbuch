import { shallowRef } from 'vue'
import i18n from '@/i18n'
import { useDialogStore } from '@/stores/dialog'

/**
 * Only one entry is edited at a time, and unsaved text is never dropped
 * without asking. Entries report when they start and stop editing; anything
 * that would end an edit (another entry, a route change, closing the grid
 * panel) asks here first.
 */
export interface EditSession {
  entryId: string
  /** Whether there are changes that haven't been saved */
  isDirty: () => boolean
  /** Ends editing without saving */
  close: () => void
  /** Goes back to the text, with the cursor where it was */
  focus?: () => void
  /** What the entry is called, to ask about it */
  name?: () => string
}

// A ref, so that what shows only while nobody writes follows it
const active = shallowRef<EditSession | null>(null)
const endListeners = new Set<() => void>()

/** Asks whether to throw away unsaved changes, of the entry `name`. Resolves true to discard. */
export function confirmDiscard(name?: string): Promise<boolean> {
  const t = i18n.global.t
  return useDialogStore().open({
    type: 'confirm',
    title: t('entry.discardTitle'),
    message: name ? t('entry.discardMessageNamed', { name }) : t('entry.discardMessage'),
    confirmText: t('entry.discard'),
    cancelText: t('entry.keepEditing'),
    destructive: true,
  })
}

export const editSession = {
  /** Called by an entry when it starts editing. */
  start(session: EditSession): void {
    active.value = session
  },

  /** Called by an entry when it stops editing. */
  end(entryId: string): void {
    if (active.value?.entryId === entryId) active.value = null
    endListeners.forEach((listener) => listener())
  },

  /** Calls back whenever an edit has ended. Returns how to stop that. */
  onEnd(listener: () => void): () => void {
    endListeners.add(listener)
    return () => endListeners.delete(listener)
  },

  isActive(): boolean {
    return active.value !== null
  },

  /** Whether an entry other than `exceptId` is being edited with unsaved changes. */
  hasUnsaved(exceptId?: string): boolean {
    return !!active.value && active.value.entryId !== exceptId && active.value.isDirty()
  },

  /**
   * Ends the current edit before something else happens. Asks first when it
   * has unsaved changes. Resolves false when the user chose to keep editing.
   * Pass `exceptId` to leave that entry's own edit alone.
   */
  async leave(exceptId?: string): Promise<boolean> {
    const current = active.value
    if (!current || current.entryId === exceptId) return true
    if (current.isDirty() && !(await confirmDiscard(current.name?.()))) {
      // The timeline may show another entry by now
      current.focus?.()
      return false
    }
    current.close()
    if (active.value === current) active.value = null
    return true
  },
}
