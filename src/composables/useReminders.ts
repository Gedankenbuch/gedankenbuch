import { watch } from 'vue'
import { useEventBus } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useEntriesStore } from '@/stores/entries'
import { ENTRY_UPDATED_EVENT, type EntryUpdatedEvent } from '@/types'
import { updateBackupReminder } from '@/utils/backupReminder'
import { noteWriting, updateReminder } from '@/utils/writingReminder'

/** Lets the reminder know when something was written, and keeps the texts of both in the user's language. */
export function useReminders(): void {
  const entriesStore = useEntriesStore()
  const { t, locale } = useI18n()
  const failed = (error: unknown) => console.warn('Failed to update the reminder', error)

  useEventBus<EntryUpdatedEvent>(ENTRY_UPDATED_EVENT).on(({ entry, before }) => {
    // Not for a new tag or a star. Without `before`, something was attached.
    if (before && before.title === entry.title && before.content === entry.content) return
    noteWriting(Date.now()).catch(failed)
  })

  // Also counts what was written on other devices, once it is synced
  watch(
    () => entriesStore.entryIndex.find((e) => e.moment <= Date.now())?.moment,
    (newest) => {
      if (newest !== undefined) noteWriting(newest).catch(failed)
    },
    { immediate: true },
  )

  // The service worker doesn't know the language, so the text is kept ready
  watch(() => locale.value, () => {
    updateReminder({ title: t('reminder.title'), body: t('reminder.body') }).catch(failed)
    updateBackupReminder({
      title: t('backup.reminder.title'),
      body: t('backup.reminder.body'),
    }).catch(failed)
  })
}
